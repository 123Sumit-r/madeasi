package com.mediqueue.email;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicLong;
import tools.jackson.databind.json.JsonMapper;

public final class ResendEmailService implements EmailService, AutoCloseable {
    private static final URI ENDPOINT = URI.create("https://api.resend.com/emails");
    private static final Duration TIMEOUT = Duration.ofSeconds(5);
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final int ATTEMPTS = 3;
    private final HttpClient client;
    private final String key, from, replyTo, account, recipient;
    private final AtomicLong resumeAt = new AtomicLong();

    ResendEmailService(String key, String from, String replyTo, String account, String recipient) {
        this(key, from, replyTo, account, recipient, true);
    }

    ResendEmailService(String key, String from, String replyTo, String account, String recipient,
            boolean requireBetaAccountPattern) {
        this(key, from, replyTo, account, recipient, requireBetaAccountPattern, HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build());
    }

    // Tests inject a mock transport. The destination URL is never configurable.
    ResendEmailService(String key, String from, String replyTo, String account, String recipient, HttpClient client) {
        this(key, from, replyTo, account, recipient, true, client);
    }

    ResendEmailService(String key, String from, String replyTo, String account, String recipient,
            boolean requireBetaAccountPattern, HttpClient client) {
        boolean validAccount = requireBetaAccountPattern
                ? account.matches("tester-[a-f0-9]{16}@beta\\.example\\.test")
                : EmailMessage.mailbox(account);
        if (!key.matches("re_[a-zA-Z0-9_-]+") || !EmailMessage.mailbox(from)
                || (!replyTo.isBlank() && !EmailMessage.mailbox(replyTo))
                || !validAccount
                || !EmailMessage.mailbox(recipient)) {
            throw new IllegalStateException("Incomplete Resend configuration or approved demo mailbox pairing.");
        }
        this.key = key;
        this.from = from;
        this.replyTo = replyTo;
        this.account = account.toLowerCase(java.util.Locale.ROOT);
        this.recipient = recipient;
        this.client = client;
    }

    private HttpRequest requestFor(EmailMessage message) {
        if (!account.equalsIgnoreCase(message.to())) throw new IllegalArgumentException("Unapproved account.");
        var body = new LinkedHashMap<String, Object>();
        body.put("from", from.equals("onboarding@resend.dev") ? "MADEASI <onboarding@resend.dev>" : from);
        body.put("to", List.of(recipient));
        if (!replyTo.isBlank()) body.put("reply_to", replyTo);
        body.put("subject", message.subject());
        body.put("text", message.text());
        body.put("html", message.html());
        return HttpRequest.newBuilder(ENDPOINT).timeout(TIMEOUT)
                .header("Authorization", "Bearer " + key)
                .header("Content-Type", "application/json")
                .header("User-Agent", "MADEASI/1.1")
                .header("Idempotency-Key", "mail/" + message.id())
                .POST(HttpRequest.BodyPublishers.ofByteArray(JSON.writeValueAsBytes(body))).build();
    }

    // The supervised local workflow and the probe never retry a POST, even on timeout.
    record ProbeReceipt(int status, UUID id, String event) {}

    ProbeReceipt submitOnce(EmailMessage message) throws IOException, InterruptedException, TimeoutException {
        var response = exchange(requestFor(message));
        int status = response.statusCode();
        if (status < 200 || status >= 300) return new ProbeReceipt(status, null, "unavailable");
        UUID id;
        try {
            id = UUID.fromString(JSON.readTree(response.body()).path("id").asString(""));
        } catch (RuntimeException invalidReceipt) {
            return new ProbeReceipt(status, null, "unconfirmed");
        }
        return new ProbeReceipt(status, id, "unavailable");
    }

    ProbeReceipt probeOnce(EmailMessage message) throws IOException, InterruptedException, TimeoutException {
        var receipt = submitOnce(message);
        UUID id = receipt.id();
        if (id == null) return receipt;
        // A sending-only key may deny this read. Preserve the accepted receipt in all cases.
        String event = "unavailable";
        try {
            var lookup = HttpRequest.newBuilder(URI.create(ENDPOINT + "/" + id)).timeout(TIMEOUT)
                    .header("Authorization", "Bearer " + key)
                    .header("User-Agent", "MADEASI/1.1").GET().build();
            var result = exchange(lookup);
            if (result.statusCode() == 200) {
                var data = JSON.readTree(result.body());
                String value = data.path("last_event").asString("");
                if (id.toString().equals(data.path("id").asString("")) && Set.of("sent", "delivered",
                        "queued", "bounced", "delivery_delayed", "failed", "suppressed", "opened",
                        "clicked", "complained", "scheduled", "canceled").contains(value)) event = value;
            } else {
                event = "unavailable (GET HTTP " + result.statusCode() + ")";
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (IOException | TimeoutException | RuntimeException ignored) {
            // Discard all response details and exception text.
        }
        return new ProbeReceipt(receipt.status(), id, event);
    }

    @Override public boolean send(EmailMessage message) {
        if (System.currentTimeMillis() < resumeAt.get()) return false;
        try {
            var request = requestFor(message);
            for (int attempt = 1; attempt <= ATTEMPTS; attempt++) {
                if (Thread.currentThread().isInterrupted() || System.currentTimeMillis() < resumeAt.get()) return false;
                long delay = 250L << (attempt - 1);
                try {
                    var response = exchange(request);
                    int status = response.statusCode();
                    if (status >= 200 && status < 300) {
                        var id = JSON.readTree(response.body()).path("id");
                        return id.isString() && !id.asString().isBlank();
                    }
                    if (status != 429 && !Set.of(408, 500, 502, 503, 504).contains(status)) return false;
                    var retryAfter = response.headers().firstValue("Retry-After");
                    if (status == 429 || retryAfter.isPresent()) {
                        long seconds = retrySeconds(retryAfter.orElse("1"));
                        if (status == 429 && !isRateLimit(response.body())) {
                            // Quota exhaustion and unknown 429s must not create a retry storm.
                            seconds = Math.max(seconds, 60);
                        }
                        delay = Math.max(delay, seconds * 1000);
                        resumeAt.accumulateAndGet(System.currentTimeMillis() + delay, Math::max);
                        if (delay > 2000) return false;
                    }
                } catch (IOException | TimeoutException transientFailure) {
                    // Ambiguous outcome. Retry the same bytes and idempotency key only.
                }
                if (attempt < ATTEMPTS) Thread.sleep(delay);
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (RuntimeException ignored) {
            // Never log provider messages, credentials, requests, destinations or exception causes.
        }
        return false;
    }

    private HttpResponse<String> exchange(HttpRequest request)
            throws InterruptedException, IOException, TimeoutException {
        var pending = client.sendAsync(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        try {
            return pending.get(TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
        } catch (ExecutionException failure) {
            if (failure.getCause() instanceof IOException io) throw io;
            throw new IllegalStateException("Email transport failed.");
        } finally {
            if (!pending.isDone()) pending.cancel(true);
        }
    }

    private static boolean isRateLimit(String body) {
        try {
            return "rate_limit_exceeded".equals(JSON.readTree(body).path("name").asString(""));
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private static long retrySeconds(String value) {
        // Resend specifies integer seconds. Fail closed on unexpected formats.
        if (!value.matches("[0-9]{1,9}")) return 60;
        return Math.max(1, Long.parseLong(value));
    }

    @Override public void close() { client.shutdownNow(); }
}

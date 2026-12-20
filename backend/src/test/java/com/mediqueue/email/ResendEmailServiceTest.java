package com.mediqueue.email;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.io.IOException;
import java.net.http.*;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(OutputCaptureExtension.class)
class ResendEmailServiceTest {
    private static final String ACCOUNT = "tester-0123456789abcdef@beta.example.test";
    private static final String RECIPIENT = "approved@example.test";
    private static final String SENDER = "sender@example.test";
    private static final String KEY = "re_" + java.util.UUID.randomUUID();
    private static final String SUCCESS = "{\"id\":\"synthetic-delivery\"}";
    private final HttpClient client = mock(HttpClient.class);
    private final ResendEmailService resend = new ResendEmailService(KEY, SENDER, "reply@example.test",
            ACCOUNT, RECIPIENT, client);
    private final EmailMessage mail = EmailTemplates.notice(ACCOUNT, "Demo", "A & B <test>", "Sign in",
            "http://127.0.0.1:18113/login");

    @SuppressWarnings("unchecked")
    private CompletableFuture<HttpResponse<String>> response(int status, String body, String retry) {
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        when(response.body()).thenReturn(body);
        when(response.headers()).thenReturn(HttpHeaders.of(retry == null ? Map.of() :
                Map.of("retry-after", List.of(retry)), (name, value) -> true));
        return CompletableFuture.completedFuture(response);
    }

    private org.mockito.stubbing.OngoingStubbing<CompletableFuture<HttpResponse<String>>> exchange() {
        return when(client.sendAsync(any(HttpRequest.class), org.mockito.ArgumentMatchers
                .<HttpResponse.BodyHandler<String>>any()));
    }

    private List<HttpRequest> requests(int expected) {
        var capture = ArgumentCaptor.forClass(HttpRequest.class);
        verify(client, times(expected)).sendAsync(capture.capture(), any());
        return capture.getAllValues();
    }

    @Test void sendsBothPartsToOnlyTheApprovedMailbox() throws Exception {
        var ok = response(200, SUCCESS, null);
        exchange().thenReturn(ok);
        assertTrue(resend.send(mail));
        var request = requests(1).getFirst();
        assertEquals("POST", request.method());
        assertEquals("https://api.resend.com/emails", request.uri().toString());
        assertTrue(request.headers().firstValue("Authorization").orElseThrow().equals("Bearer " + KEY));
        assertEquals("mail/" + mail.id(), request.headers().firstValue("Idempotency-Key").orElseThrow());
        assertEquals(5, request.timeout().orElseThrow().toSeconds());
        var bytes = new java.io.ByteArrayOutputStream();
        var subscriber = new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>() {
            public void onSubscribe(java.util.concurrent.Flow.Subscription s) { s.request(Long.MAX_VALUE); }
            public void onNext(java.nio.ByteBuffer b) { while (b.hasRemaining()) bytes.write(b.get()); }
            public void onError(Throwable cause) { fail("Body serialization failed"); }
            public void onComplete() {}
        };
        request.bodyPublisher().orElseThrow().subscribe(subscriber);
        var payload = JsonMapper.builder().build().readTree(bytes.toByteArray());
        assertEquals(1, payload.path("to").size());
        assertEquals(RECIPIENT, payload.path("to").get(0).asString());
        assertEquals(SENDER, payload.path("from").asString());
        assertEquals("reply@example.test", payload.path("reply_to").asString());
        assertEquals(mail.subject(), payload.path("subject").asString());
        assertTrue(payload.path("html").asString().contains("A &amp; B &lt;test&gt;"));
        assertTrue(payload.path("text").asString().contains("A & B <test>"));
        assertFalse(mail.toString().contains(ACCOUNT));
    }

    @Test void fixedProbeUsesOnlyThePairedAccountAndNoActionLink() {
        var test = ResendProbe.message(ACCOUNT, mail.id());
        assertEquals("MADEASI — Email Integration Test", test.subject());
        assertEquals("This is a test email from the MADEASI development environment. No action is required. "
                + "This message contains no medical or personal information.", test.text());
        assertTrue(test.html().contains(test.text()));
        assertFalse(test.html().contains("href="));
        var ok = response(200, SUCCESS, null);
        exchange().thenReturn(ok);
        var trial = new ResendEmailService(KEY, "onboarding@resend.dev", "", ACCOUNT, RECIPIENT, client);
        assertTrue(trial.send(test));
        assertEquals("mail/" + test.id(), requests(1).getFirst().headers().firstValue("Idempotency-Key").orElseThrow());
    }

    @Test void supervisedSessionAllowsOneAttemptPerApprovedTemplate(CapturedOutput output) {
        var session = new SupervisedEmailService(resend, ACCOUNT);
        assertFalse(session.send(mail));
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        exchange().thenReturn(accepted);
        for (String subject : List.of("Verify your email", "New verification link", "Email verified",
                "Welcome to MADEASI", "Reset your password", "Password changed")) {
            String title = "MADEASI | " + subject;
            assertFalse(session.send(new EmailMessage(mail.id(), RECIPIENT, title, "secret", "html")));
            assertTrue(session.send(new EmailMessage(mail.id(), ACCOUNT, title, "secret", "html")));
            assertFalse(session.send(new EmailMessage(java.util.UUID.randomUUID(), ACCOUNT, title, "secret", "html")));
        }
        assertTrue(requests(6).stream().allMatch(r -> "POST".equals(r.method())));
        for (String value : List.of(ACCOUNT, KEY, RECIPIENT, "secret")) assertFalse(output.getAll().contains(value));
    }

    @Test void resetOnlySessionRejectsOtherNoticesAndRepeatedRequests() {
        var session = new SupervisedEmailService(resend, ACCOUNT, "reset-once");
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        exchange().thenReturn(accepted);
        for (String subject : List.of("Verify your email", "New verification link", "Email verified",
                "Welcome to MADEASI", "Password changed")) {
            assertFalse(session.send(new EmailMessage(mail.id(), ACCOUNT, "MADEASI | " + subject, "test", "html")));
        }
        String reset = "MADEASI | Reset your password";
        assertFalse(session.send(new EmailMessage(mail.id(), RECIPIENT, reset, "test", "html")));
        assertTrue(session.send(new EmailMessage(mail.id(), ACCOUNT, reset, "test", "html")));
        assertFalse(session.send(new EmailMessage(java.util.UUID.randomUUID(), ACCOUNT, reset, "test", "html")));
        assertEquals("POST", requests(1).getFirst().method());
    }

    @Test void resetOnlySessionNeverRetriesOnTimeout() {
        var session = new SupervisedEmailService(resend, ACCOUNT, "reset-once");
        exchange().thenReturn(CompletableFuture.failedFuture(new HttpTimeoutException("test")));
        for (int i=0; i<2; i++) {
            assertFalse(session.send(new EmailMessage(java.util.UUID.randomUUID(), ACCOUNT,
                    "MADEASI | Reset your password", "test", "html")));
        }
        requests(1);
    }

    @Test void changeNoticeDoesNotAllowResetOrRegistrationAndCannotRepeat() {
        var session = new SupervisedEmailService(resend, ACCOUNT, "change-once");
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        exchange().thenReturn(accepted);
        for (String subject : List.of("Verify your email", "New verification link", "Email verified",
                "Welcome to MADEASI", "Reset your password")) {
            assertFalse(session.send(new EmailMessage(mail.id(), ACCOUNT, "MADEASI | " + subject, "test", "html")));
        }
        for (int i=0;i<2;i++) {
            assertEquals(i==0, session.send(new EmailMessage(java.util.UUID.randomUUID(), ACCOUNT,
                    "MADEASI | Password changed", "test", "html")));
        }
        requests(1);
    }

    @Test void recoveryScopeBlocksRegistrationAndDuplicateResetOrNotice() {
        var session = new SupervisedEmailService(resend, ACCOUNT, "recovery-only");
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        exchange().thenReturn(accepted);
        for (String subject : List.of("Verify your email", "New verification link", "Email verified",
                "Welcome to MADEASI", "Reset your password", "Password changed")) {
            var message = new EmailMessage(mail.id(), ACCOUNT, "MADEASI | " + subject, "test", "html");
            assertEquals(List.of("Reset your password", "Password changed").contains(subject), session.send(message));
            assertFalse(session.send(message));
        }
        requests(2);
    }

    @Test void registrationScopeAllowsOnlyFourDistinctMessages() {
        var session = new SupervisedEmailService(resend, ACCOUNT, "registration-only");
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        exchange().thenReturn(accepted);
        for (String subject : List.of("Verify your email", "New verification link", "Email verified",
                "Welcome to MADEASI", "Reset your password", "Password changed")) {
            var message = new EmailMessage(mail.id(), ACCOUNT, "MADEASI | " + subject, "test", "html");
            assertEquals(!subject.toLowerCase().contains("password"), session.send(message));
            assertFalse(session.send(message));
        }
        requests(4);
    }

    @Test void supervisedTimeoutConsumesApproval() {
        var session = new SupervisedEmailService(resend, ACCOUNT);
        var challenge = new EmailMessage(mail.id(), ACCOUNT, "MADEASI | Verify your email", "test", "html");
        exchange().thenReturn(CompletableFuture.failedFuture(new HttpTimeoutException("test")));
        assertFalse(session.send(challenge));
        assertFalse(session.send(challenge));
        requests(1);
    }

    @Test void probeDoesNotRepeatAnAmbiguousSend() {
        exchange().thenReturn(CompletableFuture.failedFuture(new HttpTimeoutException("test")));
        assertThrows(HttpTimeoutException.class, () -> resend.probeOnce(mail));
        assertEquals("POST", requests(1).getFirst().method());
    }

    @Test void probeDoesNotRetryServerErrors() throws Exception {
        var busy = response(503, "", null);
        exchange().thenReturn(busy);
        var receipt = resend.probeOnce(mail);
        assertEquals(503, receipt.status());
        assertNull(receipt.id());
        requests(1);
    }

    @Test void probePreservesReceiptWhenStatusLookupIsDenied() throws Exception {
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        var denied = response(401, "", null);
        exchange().thenReturn(accepted).thenReturn(denied);
        var receipt = resend.probeOnce(mail);
        assertEquals(200, receipt.status());
        assertEquals(mail.id(), receipt.id());
        assertTrue(receipt.event().contains("401"));
        var calls = requests(2);
        assertEquals("POST", calls.getFirst().method());
        assertEquals("GET", calls.getLast().method());
        assertEquals("https://api.resend.com/emails/" + mail.id(), calls.getLast().uri().toString());
    }

    @Test void probeReadsMatchingDeliveryEvent() throws Exception {
        var accepted = response(200, "{\"id\":\"" + mail.id() + "\"}", null);
        var delivered = response(200, "{\"id\":\"" + mail.id() + "\",\"last_event\":\"delivered\"}", null);
        exchange().thenReturn(accepted).thenReturn(delivered);
        assertEquals("delivered", resend.probeOnce(mail).event());
        assertEquals("GET", requests(2).getLast().method());
    }

    @Test void badSenderAndInvalidKeyAreRejectedWithoutFallback() {
        assertThrows(IllegalStateException.class, () ->
                new ResendEmailService(KEY, "bad sender", "", ACCOUNT, RECIPIENT, client));
        assertThrows(IllegalStateException.class, () ->
                new ResendEmailService("invalid", SENDER, "", ACCOUNT, RECIPIENT, client));
        verifyNoInteractions(client);
        var unauthorized = response(401, "{\"name\":\"invalid_api_key\"}", null);
        exchange().thenReturn(unauthorized);
        assertFalse(resend.send(mail));
        requests(1);
    }

    @Test void retriesTimeoutAndServerErrorWithIdenticalRequest() {
        var busy = response(503, "", null);
        var ok = response(200, SUCCESS, null);
        exchange().thenReturn(CompletableFuture.failedFuture(new HttpTimeoutException("test")))
                .thenReturn(busy).thenReturn(ok);
        assertTrue(resend.send(mail));
        var sent = requests(3);
        assertSame(sent.getFirst(), sent.get(1));
        assertSame(sent.getFirst(), sent.getLast());
    }

    @Test void transportFailureIsBoundedAndPrivate(CapturedOutput output) {
        exchange().thenReturn(CompletableFuture.failedFuture(new IOException(KEY + RECIPIENT + "private-body")));
        assertFalse(resend.send(mail));
        requests(3);
        assertFalse(output.getAll().contains(KEY) || output.getAll().contains(RECIPIENT)
                || output.getAll().contains("private-body"));
    }

    @Test void shortRateLimitHonorsProviderDelay() {
        var slow = response(429, "{\"name\":\"rate_limit_exceeded\"}", "1");
        var ok = response(200, SUCCESS, null);
        exchange().thenReturn(slow).thenReturn(ok);
        long start = System.nanoTime();
        assertTrue(resend.send(mail));
        assertTrue(System.nanoTime() - start >= TimeUnit.MILLISECONDS.toNanos(990));
        requests(2);
    }

    @Test void longCooldownBlocksOtherMessagesWithoutSleeping() {
        var slow = response(429, "{\"name\":\"rate_limit_exceeded\"}", "120");
        exchange().thenReturn(slow);
        assertFalse(resend.send(mail));
        assertFalse(resend.send(EmailTemplates.notice(ACCOUNT, "Another", "Test", "Open", "http://127.0.0.1:18113/")));
        requests(1);
    }

    @Test void quotaExhaustionIsNotRetried() {
        var quota = response(429, "{\"name\":\"daily_quota_exceeded\"}", "1");
        exchange().thenReturn(quota);
        assertFalse(resend.send(mail));
        assertFalse(resend.send(mail));
        requests(1);
    }

    @Test void authorizationFailureRedirectAndMissingReceiptFailClosed(CapturedOutput output) {
        var invalid = response(403, "sensitive-response-" + KEY, null);
        var redirect = response(302, "", null);
        var empty = response(200, "{}", null);
        exchange().thenReturn(invalid).thenReturn(redirect).thenReturn(empty);
        for (int i = 0; i < 3; i++) assertFalse(resend.send(mail));
        requests(3);
        assertFalse(output.getAll().contains(KEY));
    }

    @Test void refusesUnapprovedAccountsAndHeaderInjectionBeforeSending() {
        for (String to : List.of("admin@beta.example.test", RECIPIENT, "tester-1111111111111111@beta.example.test")) {
            assertFalse(resend.send(new EmailMessage(mail.id(), to, mail.subject(), mail.text(), mail.html())));
        }
        assertThrows(IllegalArgumentException.class, () -> new EmailMessage(mail.id(), ACCOUNT,
                "Demo\r\nBcc: unexpected@example.test", mail.text(), mail.html()));
        verifyNoInteractions(client);
    }

    @Test void defaultIsInertAndRealDeliveryRequiresCompleteExplicitApproval() {
        var config = new EmailConfiguration();
        var env = new MockEnvironment();
        assertInstanceOf(MockEmailService.class, config.emailService(env));
        env.setProperty("EMAIL_PROVIDER", "smtp");
        assertInstanceOf(SmtpEmailService.class, config.emailService(env));
        env.setProperty("SMTP_HOST", "external.example.test");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_PROVIDER", "unknown");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_PROVIDER", "resend");
        env.setProperty("EMAIL_FROM", SENDER);
        env.setProperty("RESEND_API_KEY", KEY);
        env.setProperty("EMAIL_APPROVED_ACCOUNT", ACCOUNT);
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_DELIVERY_APPROVED", "true");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_APPROVED_RECIPIENT", RECIPIENT);
        try (var service = assertInstanceOf(ResendEmailService.class, config.emailService(env))) {
            assertNotNull(service);
        }
        env.setProperty("RESEND_API_KEY", "");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
    }

    @Test void localProfileFailsClosedUnlessDevelopmentIsExplicit() {
        var config = new EmailConfiguration();
        var env = new MockEnvironment();
        env.setActiveProfiles("local", "accounts");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_PROVIDER", "smtp");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_DEVELOPMENT", "true");
        assertInstanceOf(SmtpEmailService.class, config.emailService(env));
        env.setProperty("EMAIL_PROVIDER", "mock");
        assertInstanceOf(MockEmailService.class, config.emailService(env));
        env.setProperty("EMAIL_DELIVERY_APPROVED", "true");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
    }

    @Test void localDefaultRequiresPersistentResendWithMatchingGmailAndLocalhostOrigin() {
        var config = new EmailConfiguration();
        var env = new MockEnvironment();
        env.setActiveProfiles("local", "accounts");
        env.setProperty("EMAIL_DELIVERY_APPROVED", "true");
        env.setProperty("EMAIL_FROM", "onboarding@resend.dev");
        env.setProperty("RESEND_API_KEY", KEY);
        env.setProperty("EMAIL_APPROVED_ACCOUNT", "patient@gmail.com");
        env.setProperty("EMAIL_APPROVED_RECIPIENT", "patient@gmail.com");
        env.setProperty("APP_BASE_URL", "http://localhost:5173");
        env.setProperty("accounts.base-url", "http://localhost:5173");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_WORKFLOW", "day13");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_WORKFLOW", "persistent");
        env.setProperty("accounts.base-url", "http://127.0.0.1:18113");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("accounts.base-url", "http://localhost:5173");
        env.setProperty("EMAIL_APPROVED_ACCOUNT", "other@gmail.com");
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
        env.setProperty("EMAIL_APPROVED_ACCOUNT", "patient@gmail.com");
        try (var service = assertInstanceOf(SupervisedEmailService.class, config.emailService(env))) {
            assertNotNull(service);
        }
        env.setActiveProfiles("beta", "accounts");
        env.setProperty("EMAIL_PROVIDER", "resend");
        env.setProperty("APP_BASE_URL", "http://127.0.0.1:18113");
        env.setProperty("EMAIL_APPROVED_ACCOUNT", ACCOUNT);
        assertThrows(IllegalStateException.class, () -> config.emailService(env));
    }

    @Test void persistentLocalMailAllowsFreshRequestsForOnlyTheApprovedAccountAndSixTemplates() {
        var localResend = new ResendEmailService(KEY, "onboarding@resend.dev", "", "Patient@Gmail.com", "patient@gmail.com", false, client);
        var session = new SupervisedEmailService(localResend, "Patient@Gmail.com", "persistent");
        var ok = response(200, SUCCESS, null);
        exchange().thenReturn(ok);
        for (String subject : List.of("Verify your email", "New verification link", "Email verified",
                "Welcome to MADEASI", "Reset your password", "Password changed", "Reset your password", "Password changed")) {
            assertFalse(session.send(EmailTemplates.notice("other@example.test", subject, "Body", "Open", "http://localhost:5173/login")));
            assertTrue(session.send(EmailTemplates.notice("patient@gmail.com", subject, "Body", "Open", "http://localhost:5173/login")));
        }
        assertFalse(session.send(EmailTemplates.notice("patient@gmail.com", "Unknown", "Body", "Open", "http://localhost:5173/login")));
        assertEquals(8, requests(8).stream().map(r -> r.headers().firstValue("Idempotency-Key").orElseThrow()).distinct().count());
    }
}

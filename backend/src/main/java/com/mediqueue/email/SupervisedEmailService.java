package com.mediqueue.email;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Persistent local authentication or a limited beta session. Never log message data. */
final class SupervisedEmailService implements EmailService, AutoCloseable {
    static final String PERSISTENT = "persistent";
    private static final Logger LOG = LoggerFactory.getLogger(SupervisedEmailService.class);
    private static final Map<String, String> EVENTS = Map.of(
            "MADEASI | Verify your email", "registration",
            "MADEASI | New verification link", "resend",
            "MADEASI | Email verified", "verified",
            "MADEASI | Welcome to MADEASI", "welcome",
            "MADEASI | Reset your password", "reset",
            "MADEASI | Password changed", "changed");
    static final Map<String, Set<String>> SCOPES = Map.of(
            "reset-once", Set.of("reset"),
            "change-once", Set.of("changed"),
            "recovery-only", Set.of("reset", "changed"),
            "registration-only", Set.of("registration", "resend", "verified", "welcome"),
            "day13", Set.copyOf(EVENTS.values()));
    private final Set<String> remaining = ConcurrentHashMap.newKeySet();
    private final boolean persistent;
    private final ResendEmailService provider;
    private final String account;

    SupervisedEmailService(ResendEmailService provider, String account) {
        this(provider, account, "day13");
    }

    SupervisedEmailService(ResendEmailService provider, String account, String workflow) {
        this.provider = provider;
        this.account = account.toLowerCase(java.util.Locale.ROOT);
        persistent = PERSISTENT.equals(workflow);
        if (persistent) {
            LOG.info("Local provider=resend paired=true scope=persistent");
            return;
        }
        remaining.addAll(SCOPES.get(workflow));
        LOG.info("Day13 provider=resend supervised=true paired=true scope={}", workflow);
    }

    @Override public boolean send(EmailMessage message) {
        String event = EVENTS.get(message.subject());
        if (event == null || !account.equalsIgnoreCase(message.to())) return false;
        if (persistent) {
            boolean accepted = provider.send(message);
            LOG.info("Local provider=resend event={} accepted={}", event, accepted);
            return accepted;
        }
        if (!remaining.remove(event)) return false;
        try {
            var receipt = provider.submitOnce(message);
            LOG.info("Day13 event={} http={} accepted={}", event, receipt.status(), receipt.id() != null);
            return receipt.id() != null;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (Exception ignored) {
            // No response, request, credential or exception text in operator diagnostics.
        }
        LOG.warn("Day13 event={} unconfirmed", event);
        return false;
    }

    @Override public void close() { provider.close(); }
}

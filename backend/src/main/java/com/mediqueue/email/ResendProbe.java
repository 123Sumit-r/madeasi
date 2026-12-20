package com.mediqueue.email;

import java.util.UUID;
import org.springframework.core.env.StandardEnvironment;

/** Standalone operator command. Never registered as a Spring component or a web endpoint. */
public final class ResendProbe {
    private ResendProbe() {}

    static EmailMessage message(String account, UUID id) {
        String text = "This is a test email from the MADEASI development environment. No action is required. "
                + "This message contains no medical or personal information.";
        return new EmailMessage(id, account, "MADEASI — Email Integration Test", text,
                "<!doctype html><html lang=\"en\"><body><p>" + text + "</p></body></html>");
    }

    public static void main(String[] args) {
        try {
            var env = new StandardEnvironment();
            if (args.length == 1 && "--dry-run".equals(args[0])) {
                var sample = message("tester-0000000000000000@beta.example.test", UUID.randomUUID());
                if (!new MockEmailService().send(sample)) throw new IllegalStateException();
                System.out.println("Mock probe passed. No network request.");
                return;
            }
            if (args.length != 1 || !"--approved-single-test".equals(args[0])
                    || !"resend".equals(env.getProperty("EMAIL_PROVIDER"))
                    || !"onboarding@resend.dev".equals(env.getProperty("EMAIL_FROM"))
                    || !env.getProperty("EMAIL_REPLY_TO", "").isEmpty()
                    || !env.getProperty("EMAIL_APPROVED_RECIPIENT", "").endsWith("@gmail.com")
                    || !"http://127.0.0.1:18113".equals(env.getProperty("APP_BASE_URL"))) {
                throw new IllegalStateException();
            }
            var test = message(env.getRequiredProperty("EMAIL_APPROVED_ACCOUNT"),
                    UUID.fromString(env.getRequiredProperty("EMAIL_PROBE_ID")));
            try (var service = (ResendEmailService) new EmailConfiguration().emailService(env)) {
                var receipt = service.probeOnce(test);
                System.out.println("Resend POST HTTP " + receipt.status());
                if (receipt.id() == null) throw new IllegalStateException();
                System.out.println("Provider ID " + receipt.id() + ". Delivery status " + receipt.event());
            }
            System.out.println("Resend accepted the message and returned an ID. Inbox receipt unconfirmed.");
        } catch (Exception ignored) {
            System.err.println("Probe blocked or unconfirmed. Check configuration and provider status before any retry.");
            System.exit(1);
        }
    }
}

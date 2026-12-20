package com.mediqueue.email;

import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.mail.javamail.JavaMailSenderImpl;

@Configuration(proxyBeanMethods = false)
@Profile("accounts")
public class EmailConfiguration {
    @Bean
    EmailService emailService(Environment env) {
        String from = env.getProperty("EMAIL_FROM", "");
        String reply = env.getProperty("EMAIL_REPLY_TO", "");
        boolean localApp = env.matchesProfiles("local & !beta & !prod & !production");
        String provider = env.getProperty("EMAIL_PROVIDER", localApp ? "resend" : "mock");
        if (localApp && !"resend".equals(provider) && (!"true".equals(env.getProperty("EMAIL_DEVELOPMENT"))
                || "true".equals(env.getProperty("EMAIL_DELIVERY_APPROVED")) || env.containsProperty("EMAIL_WORKFLOW"))) {
            throw new IllegalStateException("Use start-madeasi.cmd or explicitly select a development mail mode.");
        }
        return switch (provider) {
            case "mock" -> new MockEmailService();
            case "smtp" -> localSmtp(env, from, reply);
            case "resend" -> {
                if (!"true".equals(env.getProperty("EMAIL_DELIVERY_APPROVED"))) {
                    throw new IllegalStateException("Real delivery requires explicit approval.");
                }
                String account = env.getProperty("EMAIL_APPROVED_ACCOUNT", "");
                String recipient = env.getProperty("EMAIL_APPROVED_RECIPIENT", "");
                String workflow = env.getProperty("EMAIL_WORKFLOW", "");
                boolean supervised = SupervisedEmailService.SCOPES.containsKey(workflow);
                if (localApp) {
                    if (!SupervisedEmailService.PERSISTENT.equals(workflow) || !account.equalsIgnoreCase(recipient)
                            || !"http://localhost:5173".equals(env.getProperty("accounts.base-url"))) {
                        throw new IllegalStateException("Use start-madeasi.cmd for the approved local Gmail account.");
                    }
                } else if ((!workflow.isEmpty() || "dashboard-file".equals(env.getProperty("EMAIL_KEY_SOURCE")))
                        && !supervised) {
                    throw new IllegalStateException("Missing or invalid supervised workflow.");
                }
                String expectedOrigin = localApp ? "http://localhost:5173" : "http://127.0.0.1:18113";
                if ((localApp || supervised) && (!expectedOrigin.equals(env.getProperty("APP_BASE_URL"))
                        || !"onboarding@resend.dev".equals(from) || !reply.isEmpty()
                        || !recipient.endsWith("@gmail.com"))) {
                    throw new IllegalStateException("Invalid local workflow configuration.");
                }
                var service = new ResendEmailService(env.getProperty("RESEND_API_KEY", ""), from, reply,
                        account, recipient, !localApp);
                yield localApp || supervised ? new SupervisedEmailService(service, account, workflow) : service;
            }
            default -> throw new IllegalStateException("Unsupported email provider.");
        };
    }

    private EmailService localSmtp(Environment env, String from, String reply) {
        String host = env.getProperty("SMTP_HOST", "mailpit");
        if (!Set.of("mailpit", "127.0.0.1", "localhost").contains(host)
                || !"1025".equals(env.getProperty("SMTP_PORT", "1025"))) {
            throw new IllegalStateException("SMTP is reserved for local Mailpit.");
        }
        int timeout = env.getProperty("SMTP_TIMEOUT_MS", Integer.class, 3500);
        if (timeout < 100 || timeout > 10000) throw new IllegalStateException("Invalid SMTP timeout.");
        var sender = new JavaMailSenderImpl();
        sender.setHost(host);
        sender.setPort(1025);
        for (String key : Set.of("connectiontimeout", "timeout", "writetimeout")) {
            sender.getJavaMailProperties().setProperty("mail.smtp." + key, Integer.toString(timeout));
        }
        if (from.isBlank()) from = env.getProperty("SMTP_FROM", "accounts@madeasi.example.test");
        return new SmtpEmailService(sender, from, reply);
    }
}

package com.mediqueue.email;

import java.nio.charset.StandardCharsets;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;

public final class SmtpEmailService implements EmailService {
    private final JavaMailSender sender;
    private final String from;
    private final String replyTo;

    public SmtpEmailService(JavaMailSender sender, String from, String replyTo) {
        if (!EmailMessage.mailbox(from) || (!replyTo.isBlank() && !EmailMessage.mailbox(replyTo))) {
            throw new IllegalArgumentException("Invalid local sender settings.");
        }
        this.sender = sender;
        this.from = from;
        this.replyTo = replyTo;
    }

    @Override public boolean send(EmailMessage message) {
        try {
            var mime = sender.createMimeMessage();
            var helper = new MimeMessageHelper(mime, true, StandardCharsets.UTF_8.name());
            helper.setValidateAddresses(true);
            helper.setFrom(from);
            if (!replyTo.isBlank()) helper.setReplyTo(replyTo);
            helper.setTo(message.to());
            helper.setSubject(message.subject());
            helper.setText(message.text(), message.html());
            sender.send(mime);
            return true;
        } catch (Exception ignored) {
            // SMTP errors can contain destinations and bodies. Retrying an ambiguous send risks duplicates.
            return false;
        }
    }
}

package com.mediqueue.email;

import java.util.UUID;

/** One immutable delivery. Reuse this instance (including its ID) on retries. */
public record EmailMessage(UUID id, String to, String subject, String text, String html) {
    public EmailMessage {
        if (id == null || !mailbox(to) || subject == null || subject.isBlank()
                || subject.matches("(?s).*\\p{Cntrl}.*") || text == null || text.isBlank()
                || html == null || html.isBlank()) {
            throw new IllegalArgumentException("Invalid email message.");
        }
    }

    // Single plain mailbox only. No display names, lists or header control characters.
    static boolean mailbox(String address) {
        return address != null && address.length() <= 254 && !address.contains("..")
                && !address.startsWith(".") && !address.contains(".@")
                && address.matches("[a-zA-Z0-9._%+\\-]{1,64}@[a-zA-Z0-9\\-]+(?:\\.[a-zA-Z0-9\\-]+)+");
    }

    @Override public String toString() { return "EmailMessage[redacted]"; }
}

package com.mediqueue.email;

/** True means accepted by this transport, not proof of inbox delivery. */
@FunctionalInterface
public interface EmailService {
    boolean send(EmailMessage message);
}

package com.mediqueue.email;

/** No network, body storage, output or background work. Tests can inject a capturing EmailService. */
public final class MockEmailService implements EmailService {
    @Override public boolean send(EmailMessage message) {
        return true;
    }
}

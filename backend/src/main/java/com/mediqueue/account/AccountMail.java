package com.mediqueue.account;

import com.mediqueue.email.EmailService;
import com.mediqueue.email.EmailTemplates;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

@Service
@Profile("accounts")
public class AccountMail {
    private final EmailService service;
    private final String origin;

    public AccountMail(EmailService service, @Value("${accounts.base-url}") String origin) {
        if (!"http://localhost:5173".equals(origin) && !origin.matches("http://127\\.0\\.0\\.1:1811[134]")) {
            throw new IllegalArgumentException("Expected a trusted loopback origin.");
        }
        this.service = service;
        this.origin = origin;
    }

    public boolean doctorInvitation(String email,String token,String message) {
        return send(email,"Doctor invitation","A hospital invited you to register with MADEASI. "
                +"Use this email address within 48 hours. Both hospital and professional review are required. "
                +(message==null?"":message),"Register as Doctor","/register/doctor#token="+token);
    }

    boolean reset(String email, String secret) {
        return send(email, "Reset your password",
                "Open this link on the computer running MADEASI. It works once and expires 15 minutes "
                        + "after your request. If your inbox groups reset emails into a single thread, "
                        + "scroll to the newest message at the bottom before opening the link. "
                        + "If you refresh the page, reopen that newest link.",
                "Choose a new password", "/reset-password#token=" + secret);
    }

    boolean changed(String email) {
        return send(email, "Password changed",
                "Your password was changed and earlier sessions have been invalidated. Sign in again using the new password.",
                "Return to sign in", "/login");
    }

    boolean verification(String email, String secret, boolean resend) {
        return send(email, resend ? "New verification link" : "Verify your email",
                "Sign in with the matching MADEASI account and confirm this email. Only the latest link works. "
                        + "It expires in 24 hours and can be used once.",
                "Review email verification", "/verify-email#token=" + secret);
    }

    boolean verified(String email) {
        return send(email, "Email verified",
                "Your email has been confirmed. This confirms inbox access only.",
                "Return to MADEASI", "/login");
    }

    public boolean welcome(String email) {
        return send(email, "Welcome to MADEASI",
                "Your MADEASI account is ready. Sign in to explore your dashboard using fictional data only.",
                "Open MADEASI", "/login");
    }

    public boolean receptionistAccessResetNotice(String email, String hospitalName) {
        return send(email, "Receptionist access reset",
                "Your hospital administrator at " + hospitalName
                        + " reset your receptionist access credentials and invalidated earlier sessions. "
                        + "Use the one-time temporary password provided by your administrator to sign in.",
                "Sign in to MADEASI", "/login");
    }

    private boolean send(String to, String subject, String body, String action, String path) {
        try {
            return service.send(EmailTemplates.notice(to, subject, body, action, origin + path));
        } catch (RuntimeException ignored) {
            // Ensure the caller revokes an undeliverable challenge even if template creation fails.
            return false;
        }
    }
}

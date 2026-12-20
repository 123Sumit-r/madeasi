package com.mediqueue.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.mediqueue.dto.LoginRequest;
import com.mediqueue.dto.RegisterRequest;
import com.mediqueue.email.EmailMessage;
import com.mediqueue.email.EmailService;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.UnauthorizedException;
import com.mediqueue.service.AuthService;
import java.util.UUID;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

/** Explicit -Dtest=AccountEmailIT only, on a disposable migrated accounts database. */
@SpringBootTest(properties = {"EMAIL_PROVIDER=mock", "APP_BASE_URL=http://127.0.0.1:18114"})
@ActiveProfiles({"beta", "accounts"})
@ExtendWith(OutputCaptureExtension.class)
class AccountEmailIT {
    @Autowired AuthService auth;
    @Autowired WebApplicationContext context;
    @Autowired EmailVerification verification;
    @Autowired PasswordRecovery recovery;
    @Autowired RecoveryController recoveryController;
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    @MockitoBean EmailService transport;

    private final LinkedBlockingQueue<EmailMessage> inbox = new LinkedBlockingQueue<>();
    private final String id = UUID.randomUUID().toString().replace("-", "").substring(0, 16);
    private final String email = "tester-" + id + "@beta.example.test";
    private final String original = UUID.randomUUID().toString();

    private void register(boolean accepted) {
        when(transport.send(any())).thenAnswer(call -> {
            inbox.add(call.getArgument(0));
            return accepted;
        });
        auth.register(new RegisterRequest(email, "SIM-" + id, original, UserRole.PATIENT));
    }

    private String read(String subject) throws InterruptedException {
        var message = inbox.poll(10, TimeUnit.SECONDS);
        assertNotNull(message);
        assertTrue(email.equals(message.to()));
        assertEquals("MADEASI | " + subject, message.subject());
        assertFalse(message.text().contains(original) || message.html().contains(original));
        return message.text();
    }

    private String challenge(String subject, String route) throws InterruptedException {
        var match = Pattern.compile(Pattern.quote("http://127.0.0.1:18114/" + route + "#token=")
                + "([A-Za-z0-9_-]{43})").matcher(read(subject));
        assertTrue(match.find());
        return match.group(1);
    }

    @Test void registrationThroughPasswordChange(CapturedOutput output) throws Exception {
        register(true);
        String first = challenge("Verify your email", "verify-email");
        verification.queue(email, true);
        String second = challenge("New verification link", "verify-email");
        assertThrows(InvalidOperationException.class, () -> verification.verify(email, first));
        verification.verify(email, second);
        read("Email verified");
        read("Welcome to MADEASI");
        assertTrue(verification.status(email).emailVerified());
        assertThrows(InvalidOperationException.class, () -> verification.verify(email, second));
        recovery.request(email);
        String reset = challenge("Reset your password", "reset-password");
        String replacement = UUID.randomUUID().toString();
        recovery.reset(reset, replacement, replacement);
        read("Password changed");
        assertThrows(InvalidOperationException.class, () -> recovery.reset(reset, original, original));
        assertThrows(UnauthorizedException.class, () -> auth.login(new LoginRequest(email, original)));
        var login = auth.login(new LoginRequest(email, replacement));
        for (var secret : new String[]{email, original, replacement, first, second, reset, login.accessToken()}) {
            assertFalse(output.getAll().contains(secret), "Sensitive data appeared in application output");
        }
    }

    @Test void expiredVerificationAndResetCannotChangeAccount() throws Exception {
        register(true);
        String link = challenge("Verify your email", "verify-email");
        recovery.request(email);
        String reset = challenge("Reset your password", "reset-password");
        assertEquals(1, db.update("""
                update email_verification_tokens set expires_at=clock_timestamp()-interval '1 second'
                where token_hash=? and expires_at-created_at between interval '86399 seconds' and interval '86401 seconds'
                """, ActionTokens.digest(link)));
        assertEquals(1, db.update("""
                update password_reset_tokens set expires_at=clock_timestamp()-interval '1 second'
                where token_hash=? and expires_at-created_at between interval '899 seconds' and interval '901 seconds'
                """, ActionTokens.digest(reset)));
        assertThrows(InvalidOperationException.class, () -> verification.verify(email, link));
        String next = UUID.randomUUID().toString();
        assertThrows(InvalidOperationException.class, () -> recovery.reset(reset, next, next));
        assertFalse(verification.status(email).emailVerified());
        assertNotNull(auth.login(new LoginRequest(email, original)));
    }

    @Test void forgotResponsesHideAccountExistenceAndLimitThePeer() throws Exception {
        register(true);
        challenge("Verify your email", "verify-email");
        var http = new org.springframework.mock.web.MockHttpServletRequest();
        http.setRemoteAddr("192.0.2.44");
        var missing = new RecoveryController.EmailInput("unknown@example.test");
        var known = recoveryController.forgot(new RecoveryController.EmailInput(email), http);
        var unknown = recoveryController.forgot(missing, http);
        assertEquals(202, known.getStatusCode().value());
        assertEquals(known, unknown);
        challenge("Reset your password", "reset-password");
        for (int i=2; i<40; i++) assertEquals(known, recoveryController.forgot(missing, http));
        assertEquals(429, recoveryController.forgot(missing, http).getStatusCode().value());
    }

    @Test void publicHttpResetUsesEmailedFragmentAndRejectsReplay(CapturedOutput output) throws Exception {
        register(true);
        challenge("Verify your email", "verify-email");
        var mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        var json = JsonMapper.builder().build();
        int requested = mvc.perform(post("/api/v1/auth/forgot-password")
                .contentType("application/json").content(json.writeValueAsBytes(java.util.Map.of("email",email))))
                .andReturn().getResponse().getStatus();
        assertEquals(202, requested);
        String reset = challenge("Reset your password", "reset-password");
        String next = UUID.randomUUID().toString();
        var input = json.writeValueAsBytes(java.util.Map.of(
                "token", reset, "newPassword", next, "confirmPassword", next));
        for (int expected : new int[]{204,400}) {
            var response = mvc.perform(post("/api/v1/auth/reset-password")
                    .contentType("application/json").content(input)).andReturn().getResponse();
            assertEquals(expected, response.getStatus());
            if (expected == 400) assertTrue(response.getContentAsString().contains("invalid or expired"));
        }
        read("Password changed");
        for (String candidate : new String[]{original, next}) {
            int status = mvc.perform(post("/api/v1/auth/login").contentType("application/json")
                    .content(json.writeValueAsBytes(new LoginRequest(email, candidate))))
                    .andReturn().getResponse().getStatus();
            assertEquals(candidate.equals(next) ? 200 : 401, status);
        }
        for (String value : new String[]{email, original, next, reset}) {
            assertFalse(output.getAll().contains(value), "Sensitive data in test output");
        }
    }

    @Test void failedDeliveriesRevokeBothChallenges() throws Exception {
        register(false);
        String link = challenge("Verify your email", "verify-email");
        recovery.request(email);
        String reset = challenge("Reset your password", "reset-password");
        for (int i = 0; i < 100; i++) {
            int revoked = db.queryForObject("""
                    select (select count(*) from email_verification_tokens where token_hash=? and revoked)
                         + (select count(*) from password_reset_tokens where token_hash=? and revoked)
                    """, Integer.class, ActionTokens.digest(link), ActionTokens.digest(reset));
            if (revoked == 2) break;
            Thread.sleep(50);
        }
        assertThrows(InvalidOperationException.class, () -> verification.verify(email, link));
        assertThrows(InvalidOperationException.class, () -> recovery.reset(reset, original, original));
        assertTrue(verification.status(email).emailVerificationRequired());
    }
}

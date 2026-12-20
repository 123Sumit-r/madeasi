package com.mediqueue.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.mediqueue.dto.LoginRequest;
import com.mediqueue.dto.RegisterRequest;
import com.mediqueue.email.EmailMessage;
import com.mediqueue.email.EmailService;
import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.service.AuthService;
import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** Run only on disposable PostgreSQL with migration 07. */
@SpringBootTest(properties = {"EMAIL_PROVIDER=mock", "EMAIL_DEVELOPMENT=true", "APP_BASE_URL=http://localhost:5173"})
@ActiveProfiles("local")
class LocalAccountsIT {
    @Autowired AuthService auth;
    @Autowired PasswordRecovery recovery;
    @Autowired EmailVerification verification;
    @Autowired JdbcTemplate db;
    @MockitoBean EmailService transport;

    private final String id = UUID.randomUUID().toString().substring(0, 18);
    private final String email = id + "@example.test";
    private final RegisterRequest.Profile profile = new RegisterRequest.Profile(
            "MID-2026-" + String.format("%08d", Math.floorMod(id.hashCode(), 100000000))
                .replaceFirst("(.{4})", "$1-"),
            "Synthetic Patient", LocalDate.of(2000, 1, 1), Gender.OTHER, BloodGroup.O_POSITIVE);

    @Test void registerAndResetWithEightCharacters() throws Exception {
        var inbox = new LinkedBlockingQueue<EmailMessage>();
        when(transport.send(any())).thenAnswer(call -> inbox.add(call.getArgument(0)));
        String first = "Ya!" + id.substring(0, 5);
        String next = "Xb!" + id.substring(0, 5);
        assertThrows(InvalidOperationException.class, () ->
                auth.register(new RegisterRequest(email, id, first.substring(1), UserRole.PATIENT, profile)));
        auth.register(new RegisterRequest(email, id, first, UserRole.PATIENT, profile));
        assertTrue(verification.status(email).emailVerificationRequired());
        assertTrue(inbox.poll(10, TimeUnit.SECONDS).text().contains("http://localhost:5173/verify-email#token="));
        recovery.request(email);
        var match = Pattern.compile("http://localhost:5173/reset-password#token=([A-Za-z0-9_-]{43})")
                .matcher(inbox.poll(10, TimeUnit.SECONDS).text());
        assertTrue(match.find());
        assertThrows(InvalidOperationException.class, () -> recovery.reset(match.group(1), next, first));
        recovery.reset(match.group(1), next, next);
        assertNotNull(auth.login(new LoginRequest(email, next)));
        assertTrue(verification.status(email).emailVerificationRequired());
        assertEquals("MADEASI | Password changed", inbox.poll(10, TimeUnit.SECONDS).subject());
    }

    @Test void healthIdCollisionRollsBackUserAndSendsNoSecondNotice() {
        String secret = UUID.randomUUID().toString();
        when(transport.send(any())).thenReturn(true);
        auth.register(new RegisterRequest(email, id, secret, UserRole.PATIENT, profile));
        String duplicate = "second-" + email;
        assertThrows(DuplicateResourceException.class, () ->
                auth.register(new RegisterRequest(duplicate, "2" + id, secret, UserRole.PATIENT, profile)));
        assertEquals(0, db.queryForObject("select count(*) from users where email=?", Integer.class, duplicate));
        verify(transport, timeout(5000).times(1)).send(any());
    }
}

package com.mediqueue.account;

import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.mediqueue.email.EmailMessage;
import com.mediqueue.exception.GlobalExceptionHandler;
import com.mediqueue.exception.InvalidOperationException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

class PasswordRecoveryWorkflowTest {
    private final PasswordPolicy policy = new PasswordPolicy(new MockEnvironment());


    @SuppressWarnings("unchecked")
    private static TransactionTemplate immediateTx() {
        var tx = mock(TransactionTemplate.class);
        when(tx.execute(any())).thenAnswer(inv -> {
            TransactionCallback<Object> cb = inv.getArgument(0);
            return cb.doInTransaction(mock(TransactionStatus.class));
        });
        return tx;
    }

    @Test
    void requestAndResetWorkflowUsesMockEmailAndUpdatesPasswordHash() {
        var db = mock(JdbcTemplate.class);
        var encoder = new BCryptPasswordEncoder();
        var ops = new AccountOperations(db);
        var sent = new java.util.ArrayList<EmailMessage>();
        var mail = new AccountMail(sent::add, "http://127.0.0.1:18113");
        var recovery = new PasswordRecovery(policy, db, immediateTx(), encoder, ops, mail);

        try {
            String email = "tester-5fffe094d3b64e06@beta.example.test";
            when(db.queryForList(contains("from users"), eq(Long.class), eq(email))).thenReturn(List.of(23L));
            var storedHash = new AtomicReference<String>();
            when(db.update(contains("insert into password_reset_tokens"), eq(23L), eq(email), anyString()))
                    .thenAnswer(inv -> {
                        storedHash.set(inv.getArgument(3));
                        return 1;
                    });

            recovery.request(email);

            long deadline = System.currentTimeMillis() + 5000;
            while (sent.isEmpty() && System.currentTimeMillis() < deadline) {
                Thread.yield();
            }
            assertEquals(1, sent.size());
            var resetEmail = sent.getFirst();
            assertEquals("MADEASI | Reset your password", resetEmail.subject());

            var matcher = Pattern.compile("http://127\\.0\\.0\\.1:18113/reset-password#token=([A-Za-z0-9_-]{43})")
                    .matcher(resetEmail.html());
            assertTrue(matcher.find());
            String token = matcher.group(1);
            assertEquals(storedHash.get(), ActionTokens.digest(token));

            var tokenRow = new PasswordResetToken(
                    3L, 23L, email, storedHash.get(),
                    OffsetDateTime.now().minusMinutes(1),
                    OffsetDateTime.now().plusMinutes(14),
                    null, false);
            when(db.query(contains("from password_reset_tokens"), any(RowMapper.class), eq(storedHash.get())))
                    .thenReturn(List.of(tokenRow));
            when(db.update(contains("set used_at=clock_timestamp()"), eq(3L))).thenReturn(1);

            String newPass = "cypress-orchid-meadow-74";
            recovery.reset(token, newPass, newPass);

            verify(db).update(contains("set password_hash=?"),
                    argThat((String h) -> encoder.matches(newPass, h)), eq(23L));
            verify(db).update("insert into account_events(user_id,event) values (?,?)", 23L, "PASSWORD_CHANGED");

            deadline = System.currentTimeMillis() + 5000;
            while (sent.size() < 2 && System.currentTimeMillis() < deadline) {
                Thread.yield();
            }
            assertEquals(2, sent.size());
            assertEquals("MADEASI | Password changed", sent.get(1).subject());
        } finally {
            ops.shutdown();
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void expiredOrSupersededTokenReturns400AndLogsResetRejected() throws Exception {
        var db = mock(JdbcTemplate.class);
        var ops = new AccountOperations(db);
        var mail = new AccountMail(msg -> true, "http://127.0.0.1:18113");
        var recovery = new PasswordRecovery(policy, db, immediateTx(), new BCryptPasswordEncoder(), ops, mail);

        try {
            when(db.query(contains("from password_reset_tokens"), any(RowMapper.class), anyString()))
                    .thenReturn(List.of());

            MockMvc mvc = MockMvcBuilders
                    .standaloneSetup(new RecoveryController(ops, recovery))
                    .setControllerAdvice(new GlobalExceptionHandler())
                    .build();

            String staleToken = ActionTokens.issue();
            String validPass = "amber-lantern-harbor-91";
            String payload = """
                    {"token":"%s","newPassword":"%s","confirmPassword":"%s"}
                    """.formatted(staleToken, validPass, validPass);

            mvc.perform(post("/api/v1/auth/reset-password")
                            .contentType("application/json")
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("This link is invalid or expired. Request a new link."));

            verify(db).update("insert into account_events(user_id,event) values (?,?)", null, "RESET_REJECTED");
            verify(db, never()).update(contains("set password_hash=?"), any(), any());
        } finally {
            ops.shutdown();
        }
    }

    @Test
    void malformedTokenIsRejectedBeforeResetLookup() throws Exception {
        var db = mock(JdbcTemplate.class);
        var ops = new AccountOperations(db);
        var recovery = new PasswordRecovery(policy, db, immediateTx(), new BCryptPasswordEncoder(), ops,
                new AccountMail(msg -> true, "http://127.0.0.1:18113"));
        try {
            MockMvc mvc = MockMvcBuilders
                    .standaloneSetup(new RecoveryController(ops, recovery))
                    .setControllerAdvice(new GlobalExceptionHandler())
                    .build();

            String payload = """
                    {"token":"short-token","newPassword":"amber-lantern-harbor-91","confirmPassword":"amber-lantern-harbor-91"}
                    """;

            mvc.perform(post("/api/v1/auth/reset-password")
                            .contentType("application/json")
                            .content(payload))
                    .andExpect(status().isBadRequest());

            verify(db, never()).update(anyString(), eq(null), eq("RESET_REJECTED"));
        } finally {
            ops.shutdown();
        }
    }
}

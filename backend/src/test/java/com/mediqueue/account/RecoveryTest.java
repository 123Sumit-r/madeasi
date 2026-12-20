package com.mediqueue.account;

import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.mediqueue.email.SmtpEmailService;
import com.mediqueue.exception.InvalidOperationException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;

class RecoveryTest {
    private final PasswordPolicy policy = new PasswordPolicy(new MockEnvironment());

    @Test void acceptsPassphrasesAndExactLimit() {
        assertDoesNotThrow(()->policy.validate("my four blue rivers"));
        assertDoesNotThrow(()->policy.validate("x".repeat(71)+"y"));
    }
    @Test void rejectsCommonShortAndOverlongPasswords() {
        for (String p : new String[]{"123","password123456789","correct horse battery staple",
                "abcabcabcabcabc","é".repeat(37),"a".repeat(74)})
            assertThrows(InvalidOperationException.class,()->policy.validate(p));
    }
    @Test void opaqueRandomTokens() {
        String a=ActionTokens.issue(),b=ActionTokens.issue();
        assertTrue(a.matches("[A-Za-z0-9_-]{43}"));
        assertNotEquals(a,b);
        assertEquals(64,ActionTokens.digest(a).length());
        assertNotEquals(ActionTokens.digest(a),ActionTokens.digest(b));
    }
    @Test void boundedAccountRequests() {
        var ops=new AccountOperations(mock(JdbcTemplate.class));
        for(int i=0;i<4;i++) assertTrue(ops.allow("reset","demo",4));
        assertFalse(ops.allow("reset","demo",4));
        assertTrue(ops.allow("reset","other",4));
        ops.shutdown();
    }
    @Test void mailFailureDoesNotDiscloseSecrets() {
        var smtp=mock(JavaMailSender.class);
        when(smtp.createMimeMessage()).thenThrow(new RuntimeException("private failure"));
        var service=new SmtpEmailService(smtp,"demo@example.test","");
        var mail=new AccountMail(service,"http://127.0.0.1:18114");
        assertFalse(mail.reset("user@example.test",ActionTokens.issue()));
        assertThrows(IllegalArgumentException.class,()->new AccountMail(service,"https://example.test"));
    }
}

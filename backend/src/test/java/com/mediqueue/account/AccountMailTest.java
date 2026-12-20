package com.mediqueue.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.mediqueue.email.EmailMessage;
import com.mediqueue.email.SmtpEmailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.servlet.FilterChain;
import java.util.ArrayList;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class AccountMailTest {
    private static final String TO = "tester-0123456789abcdef@beta.example.test";
    private static final String ORIGIN = "http://127.0.0.1:18114";

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {ORIGIN, "http://localhost:5173"})
    void allSixTemplatesHaveMatchingPartsAndOnlyChallengesContainSecrets(String origin) {
        var sent = new ArrayList<EmailMessage>();
        var mail = new AccountMail(sent::add, origin);
        var reset = ActionTokens.issue();
        var first = ActionTokens.issue();
        var next = ActionTokens.issue();
        assertTrue(mail.reset(TO, reset));
        assertTrue(mail.verification(TO, first, false));
        assertTrue(mail.verification(TO, next, true));
        assertTrue(mail.changed(TO));
        assertTrue(mail.verified(TO));
        assertTrue(mail.welcome(TO));
        assertEquals(6, sent.stream().map(EmailMessage::id).distinct().count());
        assertEquals(6, sent.stream().map(EmailMessage::subject).distinct().count());
        String[] paths = {"/reset-password#token=" + reset, "/verify-email#token=" + first,
                "/verify-email#token=" + next, "/login", "/login", "/login"};
        for (int i = 0; i < paths.length; i++) {
            var message = sent.get(i);
            assertTrue(message.text().contains(origin + paths[i]));
            assertTrue(message.html().contains(origin + paths[i]));
            assertFalse(message.subject().contains("token="));
            assertFalse(message.toString().contains("token="));
            if (i >= 3) assertFalse((message.text() + message.html()).contains("token="));
        }
        assertTrue(sent.getFirst().text().contains("15 minutes"));
        assertTrue(sent.getFirst().html().contains("computer running MADEASI"));
        assertTrue(sent.get(1).text().contains("24 hours"));
    }

    @Test void localSmtpBuildsMultipartMailWithoutNetwork() throws Exception {
        var smtp = mock(JavaMailSender.class);
        var mime = new MimeMessage(Session.getInstance(new Properties()));
        when(smtp.createMimeMessage()).thenReturn(mime);
        var mail = new AccountMail(new SmtpEmailService(smtp, "from@example.test", "reply@example.test"), ORIGIN);
        assertTrue(mail.changed(TO));
        verify(smtp).send(mime);
        mime.saveChanges();
        assertEquals("MADEASI | Password changed", mime.getSubject());
        assertEquals("reply@example.test", mime.getReplyTo()[0].toString());
        assertEquals(TO, mime.getAllRecipients()[0].toString());
        var bytes = new java.io.ByteArrayOutputStream();
        mime.writeTo(bytes);
        var content = bytes.toString(java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(content.contains("text/html") && content.contains("text/plain"));
    }

    @Test void registrationLimitRunsBeforeTheController() throws Exception {
        var ops = new AccountOperations(mock(JdbcTemplate.class));
        try {
            var filter = new RegistrationThrottle(ops);
            var request = new MockHttpServletRequest("POST", "/api/v1/auth/register");
            request.setServletPath("/api/v1/auth/register");
            var chain = mock(FilterChain.class);
            var response = new MockHttpServletResponse();
            for (int n = 0; n < 41; n++) filter.doFilter(request, response, chain);
            assertEquals(429, response.getStatus());
            verify(chain, times(40)).doFilter(request, response);
        } finally {
            ops.shutdown();
        }
    }
}

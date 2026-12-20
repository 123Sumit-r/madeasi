package com.mediqueue.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.mediqueue.entity.User;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.service.PatientService;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class VerificationTest {
    @Test void malformedConfirmationNeverPassesValidation() {
        try (var factory=Validation.buildDefaultValidatorFactory()) {
            var validator=factory.getValidator();
            assertFalse(validator.validate(new VerificationController.Input("<invalid>")).isEmpty());
            assertFalse(validator.validate(new VerificationController.Input(null)).isEmpty());
            assertTrue(validator.validate(new VerificationController.Input(ActionTokens.issue())).isEmpty());
        }
    }
    @Test void cooldownDoesNotAffectRecoveryOrAnotherRecipient() {
        var ops=new AccountOperations(mock(JdbcTemplate.class));
        assertTrue(ops.allow("verify","a",1,60000));
        assertFalse(ops.allow("verify","a",1,60000));
        assertTrue(ops.allow("verify","b",1,60000));
        assertTrue(ops.allow("reset","a",1));
        ops.shutdown();
    }
    @Test void syntheticRegistrationRejectsOrdinaryAddressBeforeProfileCreation() {
        var patients=mock(PatientService.class);
        var env=new org.springframework.mock.env.MockEnvironment();
        env.setActiveProfiles("beta");
        var verification=new EmailVerification(null,null,patients,null,null,env);
        User user=new User();
        user.setEmail("unscripted@example.test");
        assertThrows(InvalidOperationException.class,()->verification.registered(user,null));
        verifyNoInteractions(patients);
    }
    @Test void resendResponseDoesNotDependOnAccountExistence() {
        var svc=mock(EmailVerification.class);
        var ops=mock(AccountOperations.class);
        var http=mock(jakarta.servlet.http.HttpServletRequest.class);
        when(http.getRemoteAddr()).thenReturn("loopback");
        when(ops.allow("resend-peer","loopback",40)).thenReturn(true,true,false);
        var api=new VerificationController(svc,ops);
        var a=new RecoveryController.EmailInput("a@example.test");
        var b=new RecoveryController.EmailInput("b@example.test");
        assertEquals(api.resend(a,http),api.resend(b,http));
        assertEquals(429,api.resend(a,http).getStatusCode().value());
    }
}

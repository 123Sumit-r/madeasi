package com.mediqueue.account;

import static org.junit.jupiter.api.Assertions.*;
import com.mediqueue.email.EmailMessage;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;

class DoctorInvitationTest {
    @Test void trustedFragmentAndEscapedMessage() {
        var sent=new ArrayList<EmailMessage>();
        var mail=new AccountMail(sent::add,"http://localhost:5173");
        var token=ActionTokens.issue();
        assertTrue(mail.doctorInvitation("doctor@example.test",token,"<test>"));
        var message=sent.getFirst();
        assertTrue(message.text().contains("http://localhost:5173/register/doctor#token="+token));
        assertFalse(message.html().contains("<test>"));
        assertFalse(message.toString().contains(token));
        assertNotEquals(token,ActionTokens.issue());
    }
}

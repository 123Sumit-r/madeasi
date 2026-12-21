package com.mediqueue.security;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class LiveSocketTest {
    private LiveSocket.Member member(String role) {
        return new LiveSocket.Member(role, 42, Instant.now().plusSeconds(60));
    }

    @Test void onlyOwnDashboard() {
        for (var role : new String[]{"PATIENT","DOCTOR","HOSPITAL_ADMIN"}) {
            assertTrue(LiveSocket.allowed(member(role), "/user/queue/dashboard"));
            for (var path : new String[]{"/user/43/queue/dashboard", "/topic/doctor/43",
                    "/topic/hospital/43", "/queue/dashboard", "/topic/**", "/user/queue/**"})
                assertFalse(LiveSocket.allowed(member(role), path));
        }
    }

    @Test void calendarSignalsArePatientOnly() {
        assertTrue(LiveSocket.allowed(member("PATIENT"), "/topic/directory"));
        assertTrue(LiveSocket.allowed(member("PATIENT"), "/topic/calendar/5"));
        assertFalse(LiveSocket.allowed(member("DOCTOR"), "/topic/directory"));
        assertFalse(LiveSocket.allowed(member("HOSPITAL_ADMIN"), "/topic/calendar/5"));
        assertFalse(LiveSocket.allowed(member("PATIENT"), "/topic/calendar/*"));
    }

    @Test void expiredSessionCannotSubscribe() {
        assertFalse(LiveSocket.allowed(new LiveSocket.Member("PATIENT",42,Instant.EPOCH), "/user/queue/dashboard"));
    }

    @Test void expiredJwtIsRejectedAndRemovedBeforeBrokering() {
        var jwt = new JwtService("", -10000);
        var user = new com.mediqueue.entity.User();
        user.setId(42L);
        user.setEmail("expired@example.test");
        user.setRole(com.mediqueue.entity.enums.UserRole.PATIENT);
        var guard = new LiveSocket(jwt, null, null, "http://localhost:5173");
        var headers = org.springframework.messaging.simp.stomp.StompHeaderAccessor.create(
                org.springframework.messaging.simp.stomp.StompCommand.CONNECT);
        headers.setSessionAttributes(new java.util.HashMap<>());
        headers.setNativeHeader("Authorization", "Bearer " + jwt.generateToken(user));
        headers.setLeaveMutable(true);
        var message = org.springframework.messaging.support.MessageBuilder.createMessage(
                new byte[0], headers.getMessageHeaders());
        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> guard.preSend(message, null));
        assertNull(headers.getFirstNativeHeader("Authorization"));
    }
}

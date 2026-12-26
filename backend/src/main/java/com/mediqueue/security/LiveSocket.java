package com.mediqueue.security;

import com.mediqueue.account.EmailVerification;
import com.mediqueue.repository.UserRepository;
import java.security.Principal;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ScheduledFuture;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.messaging.*;
import org.springframework.messaging.simp.config.*;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.*;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;

@Configuration
@Profile("local & !beta")
@EnableWebSocketMessageBroker
public class LiveSocket implements WebSocketMessageBrokerConfigurer, ChannelInterceptor {
    private final Map<WebSocketSession,Long> staffSockets=new java.util.concurrent.ConcurrentHashMap<>();

    @org.springframework.transaction.event.TransactionalEventListener
    public void revoked(com.mediqueue.service.HospitalOperationsService.CredentialsChanged change) {
        staffSockets.forEach((socket,id)->{
            if(id==change.userId()) {
                try { socket.close(CloseStatus.POLICY_VIOLATION); } catch (java.io.IOException ignored) {}
            }
        });
    }

    private final JwtService jwt;
    private final UserRepository users;
    private final EmailVerification verification;
    private final String[] origins;

    public LiveSocket(JwtService jwt, UserRepository users, EmailVerification verification,
                      @Value("${app.cors.allowed-origins}") String origins) {
        this.jwt = jwt;
        this.users = users;
        this.verification = verification;
        this.origins = Arrays.stream(origins.split(",")).map(String::trim)
                .filter(o -> o.matches("https?://(localhost|127[.]0[.]0[.]1)(:[0-9]+)?")).toArray(String[]::new);
    }

    @Bean
    public ThreadPoolTaskScheduler liveScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setRemoveOnCancelPolicy(true);
        return scheduler;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/api/live").setAllowedOrigins(origins)
                .addInterceptors(new org.springframework.web.socket.server.support.HttpSessionHandshakeInterceptor(List.of()) {
                    @Override public boolean beforeHandshake(org.springframework.http.server.ServerHttpRequest request,
                            org.springframework.http.server.ServerHttpResponse response, WebSocketHandler handler,
                            Map<String,Object> attributes) {
                        return Arrays.asList(origins).contains(request.getHeaders().getOrigin())
                                && request.getURI().getRawQuery() == null;
                    }
                });
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/queue", "/topic")
                .setTaskScheduler(liveScheduler()).setHeartbeatValue(new long[]{10000, 10000});
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration channel) {
        // Process each session's subscription changes in frame order. The ordered
        // broker decorator reuses immutable headers across tabs for the same user.
        channel.executor(new org.springframework.core.task.SyncTaskExecutor()).interceptors(this);
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration transport) {
        transport.setMessageSizeLimit(8192).setTimeToFirstMessage(8000);
        transport.addDecoratorFactory(handler -> new WebSocketHandlerDecorator(handler) {
            @Override public void afterConnectionEstablished(WebSocketSession session) throws Exception {
                session.getAttributes().put("socket", session);
                super.afterConnectionEstablished(session);
            }
            @Override public void afterConnectionClosed(WebSocketSession session, CloseStatus status) throws Exception {
                if (session.getAttributes().remove("expiry") instanceof ScheduledFuture<?> task) task.cancel(false);
                staffSockets.remove(session);
                super.afterConnectionClosed(session, status);
            }
        });
    }

    record Member(String role, long id, Instant expiry) implements Principal {
        @Override public String getName() { return role + "-" + id; }
    }

    private Member authenticate(String header) {
        if (header != null && header.startsWith("Bearer ")) {
            try {
                var claims = jwt.parseClaims(header.substring(7));
                var user = users.findByEmailIgnoreCase(claims.getSubject()).orElseThrow();
                var role = user.getRole().name();
                if (Boolean.TRUE.equals(user.getIsActive()) && jwt.matchesUser(claims, user.getEmail())
                        && jwt.currentPassword(claims, user.getPasswordHash())
                        && user.getId().equals(claims.get("userId", Long.class))
                        && role.equals(claims.get("role"))
                        && Set.of("PATIENT","DOCTOR","HOSPITAL_ADMIN","RECEPTIONIST","LAB_TECHNICIAN").contains(role)
                        && !verification.status(user.getEmail()).emailVerificationRequired())
                    return new Member(role, user.getId(), claims.getExpiration().toInstant());
            } catch (io.jsonwebtoken.JwtException | IllegalArgumentException | NoSuchElementException ignored) {
                // Never forward JWT parser errors or credentials to the broker.
            }
        }
        throw denied();
    }

    static boolean allowed(Member member, String destination) {
        return member.expiry().isAfter(Instant.now()) && destination != null &&
                (destination.equals("/user/queue/dashboard") || member.role().equals("PATIENT") &&
                (destination.equals("/topic/directory") || destination.matches("/topic/calendar/[1-9][0-9]{0,18}")));
    }

    private static AccessDeniedException denied() { return new AccessDeniedException("Live access denied"); }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        var h = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (h == null) throw denied();
        var command = h.getCommand();
        if (command == StompCommand.DISCONNECT) return message;
        var attributes = h.getSessionAttributes();
        if (attributes == null) throw denied();
        if (command == StompCommand.CONNECT || command == StompCommand.STOMP) {
            String header = h.getFirstNativeHeader("Authorization");
            h.removeNativeHeader("Authorization");
            if (attributes.containsKey("expiry")) throw denied();
            var member = authenticate(header);
            var socket = (WebSocketSession) attributes.get("socket");
            if(member.role().equals("RECEPTIONIST") || member.role().equals("LAB_TECHNICIAN")) {
                staffSockets.put(socket,member.id());
                authenticate(header);
            }
            attributes.put("expiry", liveScheduler().schedule(() -> {
                try { socket.close(CloseStatus.POLICY_VIOLATION); } catch (java.io.IOException ignored) {}
            }, member.expiry()));
            attributes.put("subscriptions", new HashMap<String,String>());
            h.setUser(member);
            return message;
        }
        if (!(h.getUser() instanceof Member member) || !member.expiry().isAfter(Instant.now())) throw denied();
        if (h.isHeartbeat()) return message;
        @SuppressWarnings("unchecked")
        var subscriptions = (Map<String,String>) attributes.get("subscriptions");
        String id = h.getSubscriptionId();
        if (id == null || !id.matches("[a-zA-Z0-9_-]{1,64}")) throw denied();
        if (command == StompCommand.SUBSCRIBE && allowed(member, h.getDestination())
                && subscriptions.size() < 6 && !subscriptions.containsValue(h.getDestination())
                && subscriptions.putIfAbsent(id, h.getDestination()) == null) return message;
        if (command == StompCommand.UNSUBSCRIBE && subscriptions.remove(id) != null) return message;
        throw denied();
    }
}

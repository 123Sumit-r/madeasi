package com.mediqueue.security;

import com.mediqueue.entity.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.io.DecodingException;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import javax.crypto.SecretKey;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);

    private final SecretKey signingKey;
    private final JwtParser parser;
    private final long expirationMs;
    @Value("${accounts.bind-password:false}")
    private boolean bindPassword;

    private String stamp(String encoded) {
        try {
            var mac=javax.crypto.Mac.getInstance("HmacSHA256");
            mac.init(new javax.crypto.spec.SecretKeySpec(signingKey.getEncoded(),"HmacSHA256"));
            return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(
                    mac.doFinal(("madeasi-session-v1:"+encoded).getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("Session signing failed");
        }
    }

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private org.springframework.jdbc.core.JdbcTemplate db;

    private Long labSession(Long userId) {
        return db.queryForList("select session_version from lab_staff where user_id=? and not must_change_password",
                Long.class,userId).stream().findFirst().orElse(null);
    }

    boolean currentPassword(Claims claims,String encoded) {
        if ("LAB_TECHNICIAN".equals(claims.get("role"))) {
            Long version=labSession(claims.get("userId",Long.class));
            return version!=null && version.equals(claims.get("labSession",Long.class))
                    && encoded!=null && stamp(encoded).equals(claims.get("credential",String.class));
        }
        return (!bindPassword && !"RECEPTIONIST".equals(claims.get("role"))) || (encoded!=null && stamp(encoded).equals(claims.get("credential",String.class)));
    }

    public JwtService(
            @Value("${app.jwt.secret:}") String jwtSecret,
            @Value("${app.jwt.expiration-ms:86400000}") long expirationMs) {
        this.signingKey = buildSigningKey(jwtSecret);
        this.parser = Jwts.parser().verifyWith(signingKey).build();
        this.expirationMs = expirationMs;
    }

    private SecretKey buildSigningKey(String jwtSecret) {
        if (jwtSecret == null || jwtSecret.isBlank()) {
            log.warn("JWT_SECRET is not set; using ephemeral HS256 signing key for this JVM session.");
            return Jwts.SIG.HS256.key().build();
        }
        byte[] keyBytes;
        try {
            keyBytes = Decoders.BASE64.decode(jwtSecret.trim());
        } catch (DecodingException | IllegalArgumentException ex) {
            keyBytes = jwtSecret.trim().getBytes(StandardCharsets.UTF_8);
        }
        if (keyBytes.length < 32) {
            byte[] utf8Bytes = jwtSecret.trim().getBytes(StandardCharsets.UTF_8);
            if (utf8Bytes.length < 32) {
                throw new IllegalStateException(
                        "Configured app.jwt.secret must be at least 32 bytes (256 bits) for HS256");
            }
            keyBytes = utf8Bytes;
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateToken(User user) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .subject(user.getEmail())
                .claim("labSession",user.getRole()==com.mediqueue.entity.enums.UserRole.LAB_TECHNICIAN ? labSession(user.getId()) : null)
                .claim("credential",bindPassword || user.getRole()==com.mediqueue.entity.enums.UserRole.LAB_TECHNICIAN || user.getRole()==com.mediqueue.entity.enums.UserRole.RECEPTIONIST ? stamp(user.getPasswordHash()) : null)
                .claim("userId", user.getId())
                .claim("role", user.getRole() != null ? user.getRole().name() : null)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(signingKey)
                .compact();
    }

    public String extractSubject(String token) {
        return parseClaims(token).getSubject();
    }

    public Long extractUserId(String token) {
        Object raw = parseClaims(token).get("userId");
        return raw instanceof Number number ? number.longValue() : null;
    }

    public String extractRole(String token) {
        return parseClaims(token).get("role", String.class);
    }

    public boolean isTokenValid(String token, String expectedUsername) {
        return matchesUser(parseClaims(token), expectedUsername);
    }

    boolean matchesUser(Claims claims, String expectedUsername) {
        String subject = claims.getSubject();
        Date expiration = claims.getExpiration();
        return subject != null
                && subject.equalsIgnoreCase(expectedUsername)
                && expiration != null
                && expiration.after(new Date());
    }

    public long getExpirationMs() {
        return expirationMs;
    }

    Claims parseClaims(String token) {
        return parser.parseSignedClaims(token).getPayload();
    }
}

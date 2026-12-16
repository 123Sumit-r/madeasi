package com.mediqueue.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.security.JwtService;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@Transactional
class AuthAndRbacIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    @Value("${app.jwt.secret:}")
    private String configuredJwtSecret;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .build();
    }

    @Test
    void fullRegistrationLoginJwtValidationAndRoleAuthorizationFlowAgainstPostgres()
            throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "it.patient." + suffix + "@madeasi.org";
        String phone = "+9197" + Math.abs(suffix.hashCode() % 100000000);
        String rawPassword = "PgIntegrationPassword#2026";

        // 1. User registration -> persisted with BCrypt hash
        String registerPayload = """
                {
                  "email": "%s",
                  "phone": "%s",
                  "password": "%s"
                }
                """.formatted(email, phone, rawPassword);

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist());

        User persisted = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        assertThat(persisted.getPasswordHash()).isNotEqualTo(rawPassword);
        assertThat(passwordEncoder.matches(rawPassword, persisted.getPasswordHash())).isTrue();

        // 2. Duplicate registration -> 409 Conflict
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));

        // 3. Invalid login -> 401 Unauthorized
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "identifier": "%s",
                                  "password": "WrongPassword123!"
                                }
                                """.formatted(email)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        // 4. Successful login -> real JWT
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "identifier": "%s",
                                  "password": "%s"
                                }
                                """.formatted(email, rawPassword)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();

        String body = loginResult.getResponse().getContentAsString();
        String token = extractJsonField(body, "accessToken");
        assertThat(jwtService.isTokenValid(token, email)).isTrue();

        // 5. Unauthenticated access -> 401
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized());

        // 6. Authenticated protected access with real Bearer JWT -> 200
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email));

        // 7. Manipulated ID access -> 403 Forbidden
        long otherUserId = persisted.getId() + 999L;
        mockMvc.perform(get("/api/v1/users/" + otherUserId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // 8. Patient accessing admin audit logs -> 403 Forbidden
        mockMvc.perform(get("/api/v1/audit-logs/action/VIEW")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // 9. System admin accessing audit logs -> 200 OK
        User admin = new User();
        admin.setEmail("it.admin." + suffix + "@madeasi.org");
        admin.setPhone("+9196" + Math.abs(suffix.hashCode() % 100000000));
        admin.setPasswordHash(passwordEncoder.encode("AdminPass#2026"));
        admin.setRole(UserRole.SYSTEM_ADMIN);
        admin.setIsActive(true);
        admin.setIsVerified(true);
        User savedAdmin = userRepository.saveAndFlush(admin);

        String adminToken = jwtService.generateToken(savedAdmin);
        mockMvc.perform(get("/api/v1/audit-logs/action/VIEW")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // 10. Expired token rejection -> 401 Unauthorized
        if (configuredJwtSecret != null && !configuredJwtSecret.isBlank()) {
            JwtService expiredJwtService = new JwtService(configuredJwtSecret, -10000L);
            String expiredToken = expiredJwtService.generateToken(persisted);
            mockMvc.perform(get("/api/v1/auth/me")
                            .header("Authorization", "Bearer " + expiredToken))
                    .andExpect(status().isUnauthorized());
        }
    }

    private String extractJsonField(String json, String fieldName) {
        String key = "\"" + fieldName + "\":\"";
        int start = json.indexOf(key);
        if (start < 0) {
            throw new IllegalStateException("Missing field in JSON: " + fieldName);
        }
        int valueStart = start + key.length();
        int valueEnd = json.indexOf('"', valueStart);
        return json.substring(valueStart, valueEnd);
    }
}

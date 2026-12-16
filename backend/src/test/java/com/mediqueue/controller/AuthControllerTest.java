package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.dto.AuthResponse;
import com.mediqueue.dto.LoginRequest;
import com.mediqueue.dto.RegisterRequest;
import com.mediqueue.dto.UserResponse;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.UnauthorizedException;
import com.mediqueue.security.JwtService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.AuthService;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, JwtService.class})
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private UserDetailsService userDetailsService;

    private UserResponse sampleUserResponse() {
        return new UserResponse(
                10L,
                "aarav@madeasi.org",
                "+919876543210",
                UserRole.PATIENT,
                true,
                false,
                OffsetDateTime.now(),
                OffsetDateTime.now(),
                OffsetDateTime.now()
        );
    }

    @Test
    void registerReturnsCreatedAuthResponse() throws Exception {
        AuthResponse response = AuthResponse.bearer("jwt-token-123", 86400000L, sampleUserResponse());
        when(authService.register(any(RegisterRequest.class))).thenReturn(response);

        String payload = """
                {
                  "email": "aarav@madeasi.org",
                  "phone": "+919876543210",
                  "password": "StrongPassword123!"
                }
                """;

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").value("jwt-token-123"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.email").value("aarav@madeasi.org"))
                .andExpect(jsonPath("$.user.password").doesNotExist())
                .andExpect(jsonPath("$.user.passwordHash").doesNotExist());
    }

    @Test
    void registerInvalidPayloadAndDuplicateEmailReturn400And409() throws Exception {
        String invalidPayload = """
                {
                  "email": "invalid-email",
                  "phone": "",
                  "password": "123"
                }
                """;

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.email").exists())
                .andExpect(jsonPath("$.validationErrors.phone").exists())
                .andExpect(jsonPath("$.validationErrors.password").exists());

        when(authService.register(any(RegisterRequest.class)))
                .thenThrow(new DuplicateResourceException("User", "email", "aarav@madeasi.org"));

        String duplicatePayload = """
                {
                  "email": "aarav@madeasi.org",
                  "phone": "+919876543210",
                  "password": "StrongPassword123!"
                }
                """;

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(duplicatePayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void loginReturnsOkAndInvalidCredentialsReturns401() throws Exception {
        AuthResponse response = AuthResponse.bearer("jwt-login-456", 86400000L, sampleUserResponse());
        when(authService.login(any(LoginRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "identifier": "aarav@madeasi.org",
                                  "password": "StrongPassword123!"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("jwt-login-456"))
                .andExpect(jsonPath("$.user.role").value("PATIENT"));

        when(authService.login(any(LoginRequest.class)))
                .thenThrow(new UnauthorizedException("Invalid credentials"));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "aarav@madeasi.org",
                                  "password": "WrongPassword!"
                                }
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void meRequiresValidJwtTokenAndRejectsMissingOrTamperedTokens() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        User user = new User();
        user.setId(10L);
        user.setEmail("aarav@madeasi.org");
        user.setRole(UserRole.PATIENT);

        String realJwt = jwtService.generateToken(user);
        when(userDetailsService.loadUserByUsername("aarav@madeasi.org"))
                .thenReturn(new org.springframework.security.core.userdetails.User(
                        "aarav@madeasi.org",
                        "bcrypt-hash",
                        true, true, true, true,
                        List.of(new SimpleGrantedAuthority("ROLE_PATIENT"))));
        when(authService.getCurrentUser("aarav@madeasi.org")).thenReturn(sampleUserResponse());

        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + realJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("aarav@madeasi.org"))
                .andExpect(jsonPath("$.role").value("PATIENT"));

        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer invalid.tampered.jwt"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }
}

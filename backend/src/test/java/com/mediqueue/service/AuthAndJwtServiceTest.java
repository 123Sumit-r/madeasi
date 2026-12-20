package com.mediqueue.service;

import com.mediqueue.account.PasswordPolicy;
import org.springframework.mock.env.MockEnvironment;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.mediqueue.dto.AuthResponse;
import com.mediqueue.dto.LoginRequest;
import com.mediqueue.dto.RegisterRequest;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.UnauthorizedException;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.security.JwtService;
import com.mediqueue.service.impl.AuthServiceImpl;
import com.mediqueue.service.impl.UserServiceImpl;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthAndJwtServiceTest {
    private final PasswordPolicy policy = new PasswordPolicy(new MockEnvironment());


    @Mock
    private UserRepository userRepository;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AuthServiceImpl authService;
    private UserServiceImpl userService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtService = new JwtService("test-256-bit-secret-key-for-madeasi-unit-tests-1234", 3600000L);
        authService = new AuthServiceImpl(policy, userRepository, passwordEncoder, jwtService);
        userService = new UserServiceImpl(policy, userRepository, passwordEncoder);
    }

    @Test
    void registerHashesPasswordWithBCryptAndGeneratesValidJwt() {
        when(userRepository.existsByEmailIgnoreCase("doctor@madeasi.org")).thenReturn(false);
        when(userRepository.existsByPhone("+919876543210")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User saved = invocation.getArgument(0);
            saved.setId(42L);
            return saved;
        });

        AuthResponse response = authService.register(new RegisterRequest(
                "Doctor@Madeasi.org",
                "+919876543210",
                "SecretPass#2026",
                UserRole.PATIENT
        ));

        assertThat(response.tokenType()).isEqualTo("Bearer");
        assertThat(response.user().id()).isEqualTo(42L);
        assertThat(response.user().email()).isEqualTo("doctor@madeasi.org");
        assertThat(response.user().role()).isEqualTo(UserRole.PATIENT);
        assertThat(jwtService.extractSubject(response.accessToken())).isEqualTo("doctor@madeasi.org");
        assertThat(jwtService.extractUserId(response.accessToken())).isEqualTo(42L);
        assertThat(jwtService.extractRole(response.accessToken())).isEqualTo("PATIENT");
        assertThat(jwtService.isTokenValid(response.accessToken(), "doctor@madeasi.org")).isTrue();
    }

    @Test
    void publicSignupRejectsAllStaffRoles() {
        for (UserRole role : UserRole.values()) {
            if (role != UserRole.PATIENT) {
                assertThatThrownBy(() -> authService.register(new RegisterRequest(
                        "staff@example.test", "+919000000000", java.util.UUID.randomUUID().toString(), role)))
                        .isInstanceOf(InvalidOperationException.class);
            }
        }
    }

    @Test
    void registerRejectsSystemAdminAndDuplicates() {
        assertThatThrownBy(() -> authService.register(new RegisterRequest(
                "admin@madeasi.org", "+919000000000", "StrongPass123", UserRole.SYSTEM_ADMIN)))
                .isInstanceOf(InvalidOperationException.class);

        when(userRepository.existsByEmailIgnoreCase("dup@madeasi.org")).thenReturn(true);
        assertThatThrownBy(() -> authService.register(new RegisterRequest(
                "dup@madeasi.org", "+919000000001", "StrongPass123", null)))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void loginVerifiesBCryptHashAndRejectsBadPasswordOrDisabledUser() {
        User stored = new User();
        stored.setId(7L);
        stored.setEmail("patient@madeasi.org");
        stored.setPhone("+919111111111");
        stored.setPasswordHash(passwordEncoder.encode("MySecurePass123"));
        stored.setRole(UserRole.PATIENT);
        stored.setIsActive(true);

        when(userRepository.findByEmailIgnoreCase("patient@madeasi.org"))
                .thenReturn(Optional.of(stored));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse success = authService.login(
                new LoginRequest("patient@madeasi.org", "MySecurePass123"));
        assertThat(success.accessToken()).isNotBlank();
        assertThat(stored.getLastLoginAt()).isNotNull();

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("patient@madeasi.org", "WrongPassword")))
                .isInstanceOf(UnauthorizedException.class);

        stored.setIsActive(false);
        assertThatThrownBy(() -> authService.login(
                new LoginRequest("patient@madeasi.org", "MySecurePass123")))
                .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void userServiceCreateUserNeverStoresPlaintextPassword() {
        User rawUser = new User();
        rawUser.setEmail("raw@madeasi.org");
        rawUser.setPhone("+919222222222");
        rawUser.setPasswordHash("PlainTextPassword123");
        rawUser.setRole(UserRole.PATIENT);

        when(userRepository.existsByEmailIgnoreCase("raw@madeasi.org")).thenReturn(false);
        when(userRepository.existsByPhone("+919222222222")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User saved = userService.createUser(rawUser);
        assertThat(saved.getPasswordHash()).isNotEqualTo("PlainTextPassword123");
        assertThat(saved.getPasswordHash()).startsWith("$2");
        assertThat(passwordEncoder.matches("PlainTextPassword123", saved.getPasswordHash())).isTrue();
    }
}

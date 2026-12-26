package com.mediqueue.service.impl;

import com.mediqueue.account.PasswordPolicy;
import com.mediqueue.dto.AuthResponse;
import com.mediqueue.dto.LoginRequest;
import com.mediqueue.dto.RegisterRequest;
import com.mediqueue.dto.UserResponse;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.exception.UnauthorizedException;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.security.JwtService;
import com.mediqueue.service.AuthService;
import java.time.OffsetDateTime;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AuthServiceImpl implements AuthService {

    private final PasswordPolicy policy;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private com.mediqueue.account.EmailVerification verification;

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private com.mediqueue.service.HospitalOperationsService operations;

    public AuthServiceImpl(
            PasswordPolicy policy, UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService) {
        this.policy = policy;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (request == null || request.email() == null || request.email().isBlank()
                || request.phone() == null || request.phone().isBlank()
                || request.password() == null || request.password().isBlank()) {
            throw new InvalidOperationException("Email, phone, and password are required");
        }

        String normalizedEmail = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        String normalizedPhone = request.phone().trim();
        UserRole role = request.role() != null ? request.role() : UserRole.PATIENT;

        if (role != UserRole.PATIENT) {
            throw new InvalidOperationException(
                    "Only patients may self-register. Staff accounts require administrator provisioning.");
        }
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateResourceException("User", "email", normalizedEmail);
        }
        if (userRepository.existsByPhone(normalizedPhone)) {
            throw new DuplicateResourceException("User", "phone", normalizedPhone);
        }

        policy.validate(request.password());
        User user = new User();
        user.setEmail(normalizedEmail);
        user.setPhone(normalizedPhone);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(role);
        user.setIsActive(Boolean.TRUE);
        user.setIsVerified(Boolean.FALSE);

        User saved = userRepository.save(user);
        if (verification!=null) verification.registered(saved, request.patient());
        String token = jwtService.generateToken(saved);
        return AuthResponse.bearer(token, jwtService.getExpirationMs(), UserResponse.from(saved));
    }

    @Override
    @Transactional
    public AuthResponse login(LoginRequest request) {
        if (request == null || request.identifier() == null || request.identifier().isBlank()
                || request.password() == null || request.password().isBlank()) {
            throw new InvalidOperationException("Identifier and password are required");
        }

        String identifier = request.identifier().trim();
        User user = userRepository.findByEmailIgnoreCase(identifier)
                .or(() -> userRepository.findByPhone(identifier))
                .orElseThrow(() -> new UnauthorizedException("Invalid credentials"));

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new UnauthorizedException("User account is disabled");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid credentials");
        }

        if (user.getRole()==UserRole.RECEPTIONIST || user.getRole()==UserRole.LAB_TECHNICIAN) {
            if (operations==null) throw new UnauthorizedException("Invalid credentials");
            operations.checkLogin(user,request.newPassword());
        }
        user.setLastLoginAt(OffsetDateTime.now());
        User saved = userRepository.save(user);
        String token = jwtService.generateToken(saved);
        return AuthResponse.bearer(token, jwtService.getExpirationMs(), UserResponse.from(saved));
    }

    @Override
    public UserResponse getCurrentUser(String email) {
        if (email == null || email.isBlank()) {
            throw new UnauthorizedException("Authentication is required");
        }
        User user = userRepository.findByEmailIgnoreCase(email.trim())
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
        return UserResponse.from(user);
    }
}

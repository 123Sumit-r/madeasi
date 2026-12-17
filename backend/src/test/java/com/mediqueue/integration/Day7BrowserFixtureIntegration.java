package com.mediqueue.integration;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.repository.UserRepository;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Explicit-only Day 7 local browser fixture. Its class name deliberately does not match Surefire's
 * default test patterns, so ordinary regression runs never provision or delete data. Runtime
 * values are supplied through system properties and are never embedded in source or reports.
 */
@SpringBootTest
class Day7BrowserFixtureIntegration {

    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void provisionOrCleanLocalBrowserFixtures() {
        String mode = required("day7.fixture.mode");
        if ("provision".equals(mode)) {
            provisionSystemAdmin();
            return;
        }
        if ("cleanup".equals(mode)) {
            cleanSyntheticFixtures();
            return;
        }
        if ("reset-passwords".equals(mode)) {
            resetSyntheticPasswords();
            return;
        }
        throw new IllegalArgumentException("day7.fixture.mode must be provision, cleanup, or reset-passwords");
    }

    private void provisionSystemAdmin() {
        String email = required("day7.fixture.system-admin.email");
        String phone = required("day7.fixture.system-admin.phone");
        String password = required("day7.fixture.system-admin.password");
        requireSyntheticEmail(email);
        if (userRepository.existsByEmailIgnoreCase(email) || userRepository.existsByPhone(phone)) {
            throw new IllegalStateException("Day 7 system-admin fixture already exists");
        }

        User systemAdmin = new User();
        systemAdmin.setEmail(email);
        systemAdmin.setPhone(phone);
        systemAdmin.setPasswordHash(passwordEncoder.encode(password));
        systemAdmin.setRole(UserRole.SYSTEM_ADMIN);
        systemAdmin.setIsActive(true);
        systemAdmin.setIsVerified(true);
        userRepository.saveAndFlush(systemAdmin);
    }

    private void cleanSyntheticFixtures() {
        List<String> emails = syntheticEmails("day7.fixture.cleanup.emails");
        if (emails.isEmpty()) {
            throw new IllegalArgumentException("At least one cleanup email is required");
        }

        String placeholders = String.join(",", java.util.Collections.nCopies(emails.size(), "?"));
        List<Long> userIds = jdbcTemplate.queryForList(
                "select id from users where email in (" + placeholders + ")",
                Long.class,
                emails.toArray());
        if (userIds.isEmpty()) {
            return;
        }

        String ids = String.join(",", java.util.Collections.nCopies(userIds.size(), "?"));
        List<Long> patientIds = jdbcTemplate.queryForList(
                "select id from patients where user_id in (" + ids + ")", Long.class, userIds.toArray());
        List<Long> doctorIds = jdbcTemplate.queryForList(
                "select id from doctors where user_id in (" + ids + ")", Long.class, userIds.toArray());
        List<Long> hospitalIds = jdbcTemplate.queryForList(
                "select id from hospitals where admin_user_id in (" + ids + ")", Long.class, userIds.toArray());

        deleteByIds("notifications", "user_id", userIds);
        deleteByIds("ai_triage_logs", "patient_id", patientIds);
        deleteByIds("patient_consents", "patient_id", patientIds);
        deleteByIds("patient_consents", "hospital_id", hospitalIds);
        deleteByIds("patient_consents", "doctor_id", doctorIds);
        deleteByIds("diagnostic_reports", "patient_id", patientIds);
        deleteByIds("feedback", "patient_id", patientIds);
        deleteByIds("payments", "patient_id", patientIds);
        deleteByIds("health_records", "patient_id", patientIds);
        deleteByIds("appointments", "patient_id", patientIds);
        deleteByIds("hospital_services", "hospital_id", hospitalIds);
        deleteByIds("doctors", "id", doctorIds);
        deleteByIds("patients", "id", patientIds);
        deleteByIds("hospitals", "id", hospitalIds);
        deleteByIds("users", "id", userIds);
    }

    private void resetSyntheticPasswords() {
        List<String> emails = syntheticEmails("day7.fixture.password-reset.emails");
        String passwordHash = passwordEncoder.encode(required("day7.fixture.password-reset.password"));
        for (String email : emails) {
            int changed = jdbcTemplate.update("update users set password_hash = ? where email = ?", passwordHash, email);
            if (changed != 1) {
                throw new IllegalStateException("Expected exactly one local synthetic user for password reset");
            }
        }
    }

    private List<String> syntheticEmails(String propertyName) {
        List<String> emails = Arrays.stream(required(propertyName).split(","))
                .map(String::trim)
                .filter(value -> !value.isBlank())
                .toList();
        if (emails.isEmpty()) {
            throw new IllegalArgumentException("At least one local synthetic email is required");
        }
        emails.forEach(this::requireSyntheticEmail);
        return emails;
    }

    private void deleteByIds(String table, String column, List<Long> ids) {
        if (ids.isEmpty()) {
            return;
        }
        String placeholders = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        jdbcTemplate.update("delete from " + table + " where " + column + " in (" + placeholders + ")", ids.toArray());
    }

    private static String required(String name) {
        return Objects.requireNonNull(System.getProperty(name), name + " is required").trim();
    }

    private void requireSyntheticEmail(String email) {
        if (!email.startsWith("d7.") || !email.endsWith("@example.test")) {
            throw new IllegalArgumentException("Day 7 fixtures must use d7.*@example.test identities");
        }
    }
}

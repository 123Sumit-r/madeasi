package com.mediqueue.service.impl;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.UserService;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class UserServiceImpl implements UserService {

    private static final Pattern BCRYPT_PATTERN =
            Pattern.compile("^\\$2[aby]\\$\\d{2}\\$[./A-Za-z0-9]{53}$");

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserServiceImpl(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public User createUser(User user) {
        if (user == null || user.getEmail() == null || user.getEmail().isBlank()) {
            throw new InvalidOperationException("User email is required");
        }
        if (user.getPhone() == null || user.getPhone().isBlank()) {
            throw new InvalidOperationException("User phone is required");
        }
        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            throw new InvalidOperationException("User password hash is required");
        }
        if (user.getRole() == null) {
            throw new InvalidOperationException("User role is required");
        }
        if (userRepository.existsByEmailIgnoreCase(user.getEmail())) {
            throw new DuplicateResourceException("User", "email", user.getEmail());
        }
        if (userRepository.existsByPhone(user.getPhone())) {
            throw new DuplicateResourceException("User", "phone", user.getPhone());
        }
        if (!BCRYPT_PATTERN.matcher(user.getPasswordHash()).matches()) {
            user.setPasswordHash(passwordEncoder.encode(user.getPasswordHash()));
        }
        return userRepository.save(user);
    }

    @Override
    public User getUserById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", id));
    }

    @Override
    public Optional<User> findByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email);
    }

    @Override
    public Optional<User> findByPhone(String phone) {
        return userRepository.findByPhone(phone);
    }

    @Override
    public boolean existsByEmail(String email) {
        return userRepository.existsByEmailIgnoreCase(email);
    }

    @Override
    public boolean existsByPhone(String phone) {
        return userRepository.existsByPhone(phone);
    }

    @Override
    public Page<User> getUsersByRole(UserRole role, boolean activeOnly, Pageable pageable) {
        if (activeOnly) {
            return userRepository.findByRoleAndIsActiveTrue(role, pageable);
        }
        return userRepository.findByRole(role, pageable);
    }

    @Override
    @Transactional
    public User updateVerificationStatus(Long id, boolean verified) {
        User user = getUserById(id);
        user.setIsVerified(verified);
        return userRepository.save(user);
    }

    @Override
    @Transactional
    public User updateActiveStatus(Long id, boolean active) {
        User user = getUserById(id);
        user.setIsActive(active);
        return userRepository.save(user);
    }

    @Override
    @Transactional
    public User recordLastLogin(Long id) {
        User user = getUserById(id);
        user.setLastLoginAt(OffsetDateTime.now());
        return userRepository.save(user);
    }
}

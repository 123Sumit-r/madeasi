package com.mediqueue.service;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface UserService {

    User createUser(User user);

    User getUserById(Long id);

    Optional<User> findByEmail(String email);

    Optional<User> findByPhone(String phone);

    boolean existsByEmail(String email);

    boolean existsByPhone(String phone);

    Page<User> getUsersByRole(UserRole role, boolean activeOnly, Pageable pageable);

    User updateVerificationStatus(Long id, boolean verified);

    User updateActiveStatus(Long id, boolean active);

    User recordLastLogin(Long id);
}

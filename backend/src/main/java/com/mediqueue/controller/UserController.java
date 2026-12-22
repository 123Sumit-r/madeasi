package com.mediqueue.controller;

import com.mediqueue.dto.BooleanFlagRequest;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.dto.UserCreateRequest;
import com.mediqueue.dto.UserResponse;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.service.UserService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public ResponseEntity<UserResponse> createUser(@Valid @RequestBody UserCreateRequest request) {
        User user = new User();
        user.setEmail(request.email());
        user.setPhone(request.phone());
        user.setPasswordHash(request.password());
        user.setRole(request.role());
        User saved = userService.createUser(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(UserResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #id)")
    public ResponseEntity<UserResponse> getUserById(@PathVariable Long id) {
        return ResponseEntity.ok(UserResponse.from(userService.getUserById(id)));
    }

    @GetMapping("/by-email")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or authentication.name.equalsIgnoreCase(#email)")
    public ResponseEntity<UserResponse> getUserByEmail(@RequestParam String email) {
        User user = userService.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User", "email", email));
        return ResponseEntity.ok(UserResponse.from(user));
    }

    @GetMapping("/by-phone")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserPhoneOwner(authentication, #phone)")
    public ResponseEntity<UserResponse> getUserByPhone(@RequestParam String phone) {
        User user = userService.findByPhone(phone)
                .orElseThrow(() -> new ResourceNotFoundException("User", "phone", phone));
        return ResponseEntity.ok(UserResponse.from(user));
    }

    @GetMapping("/exists/email")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN')")
    public ResponseEntity<Map<String, Boolean>> existsByEmail(@RequestParam String email) {
        return ResponseEntity.ok(Map.of("exists", userService.existsByEmail(email)));
    }

    @GetMapping("/exists/phone")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN')")
    public ResponseEntity<Map<String, Boolean>> existsByPhone(@RequestParam String phone) {
        return ResponseEntity.ok(Map.of("exists", userService.existsByPhone(phone)));
    }

    @GetMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or (!@environment.matchesProfiles('local') and hasRole('HOSPITAL_ADMIN') and #role.name() == 'DOCTOR')")
    public ResponseEntity<PagedResponse<UserResponse>> getUsersByRole(
            @RequestParam UserRole role,
            @RequestParam(defaultValue = "true") boolean activeOnly,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<User> page = userService.getUsersByRole(role, activeOnly, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, UserResponse::from));
    }

    @PatchMapping("/{id}/verification")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public ResponseEntity<UserResponse> updateVerificationStatus(
            @PathVariable Long id,
            @Valid @RequestBody BooleanFlagRequest request) {
        User updated = userService.updateVerificationStatus(id, request.value());
        return ResponseEntity.ok(UserResponse.from(updated));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public ResponseEntity<UserResponse> updateActiveStatus(
            @PathVariable Long id,
            @Valid @RequestBody BooleanFlagRequest request) {
        User updated = userService.updateActiveStatus(id, request.value());
        return ResponseEntity.ok(UserResponse.from(updated));
    }

    @PatchMapping("/{id}/last-login")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #id)")
    public ResponseEntity<UserResponse> recordLastLogin(@PathVariable Long id) {
        return ResponseEntity.ok(UserResponse.from(userService.recordLastLogin(id)));
    }
}

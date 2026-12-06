package com.mediqueue.dto;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import java.time.OffsetDateTime;

public record UserResponse(
        Long id,
        String email,
        String phone,
        UserRole role,
        Boolean isActive,
        Boolean isVerified,
        OffsetDateTime lastLoginAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getEmail(),
                user.getPhone(),
                user.getRole(),
                user.getIsActive(),
                user.getIsVerified(),
                user.getLastLoginAt(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }
}

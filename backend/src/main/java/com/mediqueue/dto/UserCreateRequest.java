package com.mediqueue.dto;

import com.mediqueue.entity.enums.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UserCreateRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Valid email is required")
        @Size(max = 255)
        String email,

        @NotBlank(message = "Phone is required")
        @Size(max = 20)
        String phone,

        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 72, message = "Password length is outside the allowed range (maximum 72 UTF-8 bytes).")
        String password,

        @NotNull(message = "User role is required")
        UserRole role
) {
}

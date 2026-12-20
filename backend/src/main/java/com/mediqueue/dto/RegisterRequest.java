package com.mediqueue.dto;

import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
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

        UserRole role,
        @Valid Profile patient
) {
    public RegisterRequest(String email, String phone, String password, UserRole role) {
        this(email, phone, password, role, null);
    }

    public record Profile(
            @NotBlank @Pattern(regexp = "MID-[0-9]{4}-[0-9]{4}-[0-9]{4}") String madeasiHealthId,
            @NotBlank @Size(max = 150) String fullName,
            @NotNull @PastOrPresent LocalDate dateOfBirth,
            @NotNull Gender gender,
            BloodGroup bloodGroup
    ) {}
}

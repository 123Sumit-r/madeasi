package com.mediqueue.dto;

import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record PatientCreateRequest(
        @NotNull(message = "User ID is required")
        Long userId,

        @NotBlank(message = "MADEASI Health ID is required")
        @Size(max = 32)
        String madeasiHealthId,

        @NotBlank(message = "Full name is required")
        @Size(max = 150)
        String fullName,

        @NotNull(message = "Date of birth is required")
        @PastOrPresent(message = "Date of birth cannot be in the future")
        LocalDate dateOfBirth,

        @NotNull(message = "Gender is required")
        Gender gender,

        BloodGroup bloodGroup,

        @Size(max = 150)
        String emergencyContactName,

        @Size(max = 20)
        String emergencyContactPhone,

        String address,
        String allergiesSummary,
        String chronicConditions
) {
}

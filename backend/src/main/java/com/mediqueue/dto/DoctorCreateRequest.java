package com.mediqueue.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record DoctorCreateRequest(
        @NotNull(message = "User ID is required")
        Long userId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        @NotBlank(message = "Medical license number is required")
        @Size(max = 100)
        String medicalLicenseNo,

        @NotBlank(message = "Full name is required")
        @Size(max = 150)
        String fullName,

        @NotBlank(message = "Specialization is required")
        @Size(max = 120)
        String specialization,

        @NotBlank(message = "Department is required")
        @Size(max = 120)
        String department,

        @NotBlank(message = "Qualification is required")
        @Size(max = 200)
        String qualification,

        @Min(value = 0, message = "Experience years cannot be negative")
        Integer experienceYears,

        @DecimalMin(value = "0.00", message = "Consultation fee cannot be negative")
        BigDecimal consultationFee,

        @DecimalMin(value = "0.00", message = "Emergency priority fee cannot be negative")
        BigDecimal emergencyPriorityFee,

        @Min(value = 1, message = "Average consultation minutes must be positive")
        Integer avgConsultationMins
) {
}

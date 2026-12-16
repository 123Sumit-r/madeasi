package com.mediqueue.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;

/** Data sent to the AI service excludes names, contact details, and clinical record identifiers. */
public record AiTriageAssessmentRequest(
        @NotNull(message = "Patient ID is required") Long patientId,
        Long appointmentId,
        @NotBlank(message = "Symptoms are required") @Size(max = 2000) String symptoms,
        @Pattern(regexp = "CHILD|ADULT|SENIOR", message = "Age group must be CHILD, ADULT, or SENIOR")
        String ageGroup,
        @Min(value = 0, message = "Duration cannot be negative") @Max(value = 365) Integer durationDays,
        @Min(value = 1, message = "Severity must be between 1 and 5")
        @Max(value = 5, message = "Severity must be between 1 and 5") Integer severitySelfRating,
        @Min(value = 0, message = "Queue count cannot be negative") @Max(value = 500) Integer existingQueueCount,
        @Min(value = 3, message = "Average consultation time must be at least 3 minutes")
        @Max(value = 60, message = "Average consultation time must be at most 60 minutes") Integer avgConsultationMins
) {
}

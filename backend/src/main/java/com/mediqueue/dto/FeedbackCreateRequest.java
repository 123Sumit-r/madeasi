package com.mediqueue.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record FeedbackCreateRequest(
        @NotNull(message = "Patient ID is required")
        Long patientId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        Long doctorId,
        Long appointmentId,

        @NotNull(message = "Rating is required")
        @Min(value = 1, message = "Rating must be between 1 and 5")
        @Max(value = 5, message = "Rating must be between 1 and 5")
        Short rating,

        @Min(value = 1, message = "Wait time rating must be between 1 and 5")
        @Max(value = 5, message = "Wait time rating must be between 1 and 5")
        Short waitTimeRating,

        String comments,
        Boolean isAnonymous
) {
}

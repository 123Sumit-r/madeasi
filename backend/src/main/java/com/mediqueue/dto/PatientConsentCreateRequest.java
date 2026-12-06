package com.mediqueue.dto;

import com.mediqueue.entity.enums.ConsentScope;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

public record PatientConsentCreateRequest(
        @NotNull(message = "Patient ID is required")
        Long patientId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        Long doctorId,

        @NotNull(message = "Consent scope is required")
        ConsentScope consentScope,

        OffsetDateTime expiresAt
) {
}

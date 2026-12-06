package com.mediqueue.dto;

import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import java.time.OffsetDateTime;

public record PatientConsentResponse(
        Long id,
        Long patientId,
        Long hospitalId,
        Long doctorId,
        ConsentScope consentScope,
        ConsentStatus status,
        OffsetDateTime grantedAt,
        OffsetDateTime expiresAt,
        OffsetDateTime revokedAt
) {
    public static PatientConsentResponse from(PatientConsent consent) {
        return new PatientConsentResponse(
                consent.getId(),
                consent.getPatient() != null ? consent.getPatient().getId() : null,
                consent.getHospital() != null ? consent.getHospital().getId() : null,
                consent.getDoctor() != null ? consent.getDoctor().getId() : null,
                consent.getConsentScope(),
                consent.getStatus(),
                consent.getGrantedAt(),
                consent.getExpiresAt(),
                consent.getRevokedAt()
        );
    }
}

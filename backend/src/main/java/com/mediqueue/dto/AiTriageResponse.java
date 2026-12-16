package com.mediqueue.dto;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.enums.TriageUrgency;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record AiTriageResponse(
        Long id,
        Long patientId,
        Long appointmentId,
        String symptomsInput,
        TriageUrgency predictedUrgency,
        String recommendedDepartment,
        Integer estimatedWaitMins,
        BigDecimal confidenceScore,
        String modelVersion,
        OffsetDateTime createdAt,
        String guidanceDisclaimer
) {
    public static final String PRELIMINARY_GUIDANCE_DISCLAIMER =
            "Preliminary triage guidance only — not a medical diagnosis. "
                    + "Please consult a qualified healthcare professional or seek emergency care if symptoms worsen.";

    public static AiTriageResponse from(AiTriageLog log) {
        return new AiTriageResponse(
                log.getId(),
                log.getPatient() != null ? log.getPatient().getId() : null,
                log.getAppointment() != null ? log.getAppointment().getId() : null,
                log.getSymptomsInput(),
                log.getPredictedUrgency(),
                log.getRecommendedDepartment(),
                log.getEstimatedWaitMins(),
                log.getConfidenceScore(),
                log.getModelVersion(),
                log.getCreatedAt(),
                PRELIMINARY_GUIDANCE_DISCLAIMER
        );
    }
}

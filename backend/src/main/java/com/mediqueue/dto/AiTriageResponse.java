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
        OffsetDateTime createdAt
) {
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
                log.getCreatedAt()
        );
    }
}

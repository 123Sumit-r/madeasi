package com.mediqueue.dto;

import com.mediqueue.entity.HealthRecord;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;

public record HealthRecordResponse(
        Long id,
        Long patientId,
        Long doctorId,
        Long hospitalId,
        Long appointmentId,
        String recordCode,
        OffsetDateTime visitDate,
        String diagnosis,
        String symptomsSummary,
        String clinicalNotes,
        Map<String, Object> prescriptionJson,
        Map<String, Object> vitalsJson,
        LocalDate followUpDate,
        Boolean isConfidential,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static HealthRecordResponse from(HealthRecord record) {
        return new HealthRecordResponse(
                record.getId(),
                record.getPatient() != null ? record.getPatient().getId() : null,
                record.getDoctor() != null ? record.getDoctor().getId() : null,
                record.getHospital() != null ? record.getHospital().getId() : null,
                record.getAppointment() != null ? record.getAppointment().getId() : null,
                record.getRecordCode(),
                record.getVisitDate(),
                record.getDiagnosis(),
                record.getSymptomsSummary(),
                record.getClinicalNotes(),
                record.getPrescriptionJson(),
                record.getVitalsJson(),
                record.getFollowUpDate(),
                record.getIsConfidential(),
                record.getCreatedAt(),
                record.getUpdatedAt()
        );
    }
}

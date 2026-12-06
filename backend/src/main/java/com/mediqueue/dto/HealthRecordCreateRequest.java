package com.mediqueue.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;

public record HealthRecordCreateRequest(
        @NotNull(message = "Patient ID is required")
        Long patientId,

        @NotNull(message = "Doctor ID is required")
        Long doctorId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        Long appointmentId,

        @NotBlank(message = "Record code is required")
        @Size(max = 40)
        String recordCode,

        OffsetDateTime visitDate,

        @NotBlank(message = "Diagnosis is required")
        String diagnosis,

        String symptomsSummary,
        String clinicalNotes,
        Map<String, Object> prescriptionJson,
        Map<String, Object> vitalsJson,
        LocalDate followUpDate,
        Boolean isConfidential
) {
}

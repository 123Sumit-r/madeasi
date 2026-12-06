package com.mediqueue.dto;

import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.Map;

public record DiagnosticReportCreateRequest(
        @NotNull(message = "Patient ID is required")
        Long patientId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        Long orderedByDoctorId,
        Long appointmentId,
        Long healthRecordId,

        @NotBlank(message = "Report code is required")
        @Size(max = 50)
        String reportCode,

        @NotBlank(message = "Test name is required")
        @Size(max = 200)
        String testName,

        @NotBlank(message = "Test category is required")
        @Size(max = 100)
        String testCategory,

        @NotNull(message = "Source type is required")
        ReportSourceType sourceType,

        @Size(max = 150)
        String externalLabName,

        @Size(max = 120)
        String externalApiRef,

        ReportStatus reportStatus,
        String fileUrl,
        String findingsSummary,
        Map<String, Object> structuredResultJson,
        OffsetDateTime reportDate
) {
}

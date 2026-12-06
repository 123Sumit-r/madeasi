package com.mediqueue.dto;

import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import java.time.OffsetDateTime;
import java.util.Map;

public record DiagnosticReportResponse(
        Long id,
        Long patientId,
        Long hospitalId,
        Long orderedByDoctorId,
        Long appointmentId,
        Long healthRecordId,
        String reportCode,
        String testName,
        String testCategory,
        ReportSourceType sourceType,
        String externalLabName,
        String externalApiRef,
        ReportStatus reportStatus,
        String fileUrl,
        String findingsSummary,
        Map<String, Object> structuredResultJson,
        OffsetDateTime reportDate,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static DiagnosticReportResponse from(DiagnosticReport report) {
        return new DiagnosticReportResponse(
                report.getId(),
                report.getPatient() != null ? report.getPatient().getId() : null,
                report.getHospital() != null ? report.getHospital().getId() : null,
                report.getOrderedByDoctor() != null ? report.getOrderedByDoctor().getId() : null,
                report.getAppointment() != null ? report.getAppointment().getId() : null,
                report.getHealthRecord() != null ? report.getHealthRecord().getId() : null,
                report.getReportCode(),
                report.getTestName(),
                report.getTestCategory(),
                report.getSourceType(),
                report.getExternalLabName(),
                report.getExternalApiRef(),
                report.getReportStatus(),
                report.getFileUrl(),
                report.getFindingsSummary(),
                report.getStructuredResultJson(),
                report.getReportDate(),
                report.getCreatedAt(),
                report.getUpdatedAt()
        );
    }
}

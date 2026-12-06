package com.mediqueue.service;

import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface DiagnosticReportService {

    DiagnosticReport createReport(
            DiagnosticReport report,
            Long patientId,
            Long hospitalId,
            Long doctorId,
            Long appointmentId,
            Long healthRecordId
    );

    DiagnosticReport getReportById(Long id);

    DiagnosticReport getReportByCode(String reportCode);

    DiagnosticReport getReportByExternalApiRef(String externalApiRef);

    Page<DiagnosticReport> getPatientReports(Long patientId, Pageable pageable);

    Page<DiagnosticReport> getPatientReportsBySource(
            Long patientId,
            ReportSourceType sourceType,
            Pageable pageable
    );

    Page<DiagnosticReport> getHospitalReportsByStatus(
            Long hospitalId,
            ReportStatus status,
            Pageable pageable
    );

    Page<DiagnosticReport> getReportsByDoctor(Long doctorId, Pageable pageable);

    List<DiagnosticReport> getReportsByAppointment(Long appointmentId);

    List<DiagnosticReport> getReportsByHealthRecord(Long healthRecordId);

    DiagnosticReport updateReportStatus(Long id, ReportStatus status, String findingsSummary);
}

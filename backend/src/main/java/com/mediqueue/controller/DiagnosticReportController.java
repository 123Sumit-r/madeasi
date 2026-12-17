package com.mediqueue.controller;

import com.mediqueue.dto.DiagnosticReportCreateRequest;
import com.mediqueue.dto.DiagnosticReportResponse;
import com.mediqueue.dto.DiagnosticReportStatusUpdateRequest;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import com.mediqueue.service.DiagnosticReportService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/diagnostic-reports")
public class DiagnosticReportController {

    private final DiagnosticReportService diagnosticReportService;

    public DiagnosticReportController(DiagnosticReportService diagnosticReportService) {
        this.diagnosticReportService = diagnosticReportService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'LAB_STAFF') or @authz.isHospitalAdmin(authentication, #request.hospitalId()) or @authz.isDoctorInHospital(authentication, #request.orderedByDoctorId(), #request.hospitalId())")
    public ResponseEntity<DiagnosticReportResponse> createReport(
            @Valid @RequestBody DiagnosticReportCreateRequest request) {
        DiagnosticReport report = new DiagnosticReport();
        report.setReportCode(request.reportCode());
        report.setTestName(request.testName());
        report.setTestCategory(request.testCategory());
        report.setSourceType(request.sourceType());
        report.setExternalLabName(request.externalLabName());
        report.setExternalApiRef(request.externalApiRef());
        if (request.reportStatus() != null) {
            report.setReportStatus(request.reportStatus());
        }
        report.setFileUrl(request.fileUrl());
        report.setFindingsSummary(request.findingsSummary());
        report.setStructuredResultJson(request.structuredResultJson());
        report.setReportDate(request.reportDate());

        DiagnosticReport saved = diagnosticReportService.createReport(
                report,
                request.patientId(),
                request.hospitalId(),
                request.orderedByDoctorId(),
                request.appointmentId(),
                request.healthRecordId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(DiagnosticReportResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessDiagnosticReport(authentication, #id)")
    public ResponseEntity<DiagnosticReportResponse> getReportById(@PathVariable Long id) {
        return ResponseEntity.ok(
                DiagnosticReportResponse.from(diagnosticReportService.getReportById(id)));
    }

    @GetMapping("/code/{reportCode}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessDiagnosticReportByCode(authentication, #reportCode)")
    public ResponseEntity<DiagnosticReportResponse> getReportByCode(
            @PathVariable String reportCode) {
        return ResponseEntity.ok(
                DiagnosticReportResponse.from(diagnosticReportService.getReportByCode(reportCode)));
    }

    @GetMapping("/external-ref/{externalApiRef}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessDiagnosticReportByExternalRef(authentication, #externalApiRef)")
    public ResponseEntity<DiagnosticReportResponse> getReportByExternalApiRef(
            @PathVariable String externalApiRef) {
        return ResponseEntity.ok(DiagnosticReportResponse.from(
                diagnosticReportService.getReportByExternalApiRef(externalApiRef)));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canReadHistory(authentication, #patientId, 'DIAGNOSTICS_ONLY')")
    public ResponseEntity<PagedResponse<DiagnosticReportResponse>> getPatientReports(
            @PathVariable Long patientId,
            @RequestParam(required = false) ReportSourceType sourceType,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<DiagnosticReport> page = sourceType != null
                ? diagnosticReportService.getPatientReportsBySource(patientId, sourceType, pageable)
                : diagnosticReportService.getPatientReports(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, DiagnosticReportResponse::from));
    }

    @GetMapping("/hospital/{hospitalId}")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'LAB_STAFF') or @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<PagedResponse<DiagnosticReportResponse>> getHospitalReportsByStatus(
            @PathVariable Long hospitalId,
            @RequestParam ReportStatus status,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<DiagnosticReport> page = diagnosticReportService.getHospitalReportsByStatus(
                hospitalId, status, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, DiagnosticReportResponse::from));
    }

    @GetMapping("/doctor/{doctorId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isDoctorOwner(authentication, #doctorId)")
    public ResponseEntity<PagedResponse<DiagnosticReportResponse>> getReportsByDoctor(
            @PathVariable Long doctorId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<DiagnosticReport> page = diagnosticReportService.getReportsByDoctor(doctorId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, DiagnosticReportResponse::from));
    }

    @GetMapping("/appointment/{appointmentId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #appointmentId)")
    public ResponseEntity<List<DiagnosticReportResponse>> getReportsByAppointment(
            @PathVariable Long appointmentId) {
        List<DiagnosticReportResponse> response = diagnosticReportService
                .getReportsByAppointment(appointmentId)
                .stream()
                .map(DiagnosticReportResponse::from)
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/health-record/{healthRecordId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessHealthRecord(authentication, #healthRecordId)")
    public ResponseEntity<List<DiagnosticReportResponse>> getReportsByHealthRecord(
            @PathVariable Long healthRecordId) {
        List<DiagnosticReportResponse> response = diagnosticReportService
                .getReportsByHealthRecord(healthRecordId)
                .stream()
                .map(DiagnosticReportResponse::from)
                .toList();
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canManageDiagnosticReport(authentication, #id)")
    public ResponseEntity<DiagnosticReportResponse> updateReportStatus(
            @PathVariable Long id,
            @Valid @RequestBody DiagnosticReportStatusUpdateRequest request) {
        DiagnosticReport updated = diagnosticReportService.updateReportStatus(
                id,
                request.status(),
                request.findingsSummary()
        );
        return ResponseEntity.ok(DiagnosticReportResponse.from(updated));
    }
}

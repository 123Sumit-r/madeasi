package com.mediqueue.controller;

import com.mediqueue.dto.HealthRecordCreateRequest;
import com.mediqueue.dto.HealthRecordResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.service.HealthRecordService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/health-records")
public class HealthRecordController {

    private final HealthRecordService healthRecordService;

    public HealthRecordController(HealthRecordService healthRecordService) {
        this.healthRecordService = healthRecordService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isDoctorInHospital(authentication, #request.doctorId(), #request.hospitalId()) or @authz.isHospitalAdmin(authentication, #request.hospitalId())")
    public ResponseEntity<HealthRecordResponse> createHealthRecord(
            @Valid @RequestBody HealthRecordCreateRequest request) {
        HealthRecord record = new HealthRecord();
        record.setRecordCode(request.recordCode());
        record.setVisitDate(request.visitDate());
        record.setDiagnosis(request.diagnosis());
        record.setSymptomsSummary(request.symptomsSummary());
        record.setClinicalNotes(request.clinicalNotes());
        record.setPrescriptionJson(request.prescriptionJson());
        record.setVitalsJson(request.vitalsJson());
        record.setFollowUpDate(request.followUpDate());
        if (request.isConfidential() != null) {
            record.setIsConfidential(request.isConfidential());
        }

        HealthRecord saved = healthRecordService.createHealthRecord(
                record,
                request.patientId(),
                request.doctorId(),
                request.hospitalId(),
                request.appointmentId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(HealthRecordResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessHealthRecord(authentication, #id)")
    public ResponseEntity<HealthRecordResponse> getHealthRecordById(@PathVariable Long id) {
        return ResponseEntity.ok(
                HealthRecordResponse.from(healthRecordService.getHealthRecordById(id)));
    }

    @GetMapping("/code/{recordCode}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessHealthRecordByCode(authentication, #recordCode)")
    public ResponseEntity<HealthRecordResponse> getHealthRecordByCode(
            @PathVariable String recordCode) {
        return ResponseEntity.ok(
                HealthRecordResponse.from(healthRecordService.getHealthRecordByCode(recordCode)));
    }

    @GetMapping("/appointment/{appointmentId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #appointmentId)")
    public ResponseEntity<HealthRecordResponse> getHealthRecordByAppointmentId(
            @PathVariable Long appointmentId) {
        return ResponseEntity.ok(HealthRecordResponse.from(
                healthRecordService.getHealthRecordByAppointmentId(appointmentId)));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canReadHistory(authentication, #patientId, 'RECORDS_ONLY')")
    public ResponseEntity<PagedResponse<HealthRecordResponse>> getPatientHealthHistory(
            @PathVariable Long patientId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<HealthRecord> page = healthRecordService.getPatientHealthHistory(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, HealthRecordResponse::from));
    }

    @GetMapping("/patient/{patientId}/hospital/{hospitalId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPatientAtHospital(authentication, #patientId, #hospitalId)")
    public ResponseEntity<PagedResponse<HealthRecordResponse>> getPatientHealthHistoryByHospital(
            @PathVariable Long patientId,
            @PathVariable Long hospitalId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<HealthRecord> page = healthRecordService.getPatientHealthHistoryByHospital(
                patientId, hospitalId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, HealthRecordResponse::from));
    }

    @GetMapping("/doctor/{doctorId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isDoctorOwner(authentication, #doctorId)")
    public ResponseEntity<PagedResponse<HealthRecordResponse>> getDoctorHealthRecords(
            @PathVariable Long doctorId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<HealthRecord> page = healthRecordService.getDoctorHealthRecords(doctorId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, HealthRecordResponse::from));
    }
}

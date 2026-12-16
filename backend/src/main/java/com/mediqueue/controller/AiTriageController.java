package com.mediqueue.controller;

import com.mediqueue.dto.AiTriageCreateRequest;
import com.mediqueue.dto.AiTriageAssessmentRequest;
import com.mediqueue.dto.AiTriageAssessmentResponse;
import com.mediqueue.dto.AiTriageResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.service.AiTriageService;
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

/**
 * REST controller for preliminary AI triage logs and routing guidance.
 * Responses provide preliminary routing guidance only, never medical diagnoses.
 */
@RestController
@RequestMapping("/api/v1/ai-triage")
public class AiTriageController {

    private final AiTriageService aiTriageService;

    public AiTriageController(AiTriageService aiTriageService) {
        this.aiTriageService = aiTriageService;
    }

    @PostMapping("/assess")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'DOCTOR', 'HOSPITAL_ADMIN') or @authz.isPatientOwner(authentication, #request.patientId())")
    public ResponseEntity<AiTriageAssessmentResponse> assessSymptoms(
            @Valid @RequestBody AiTriageAssessmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(aiTriageService.assessAndSave(request));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'DOCTOR', 'HOSPITAL_ADMIN') or @authz.isPatientOwner(authentication, #request.patientId())")
    public ResponseEntity<AiTriageResponse> saveTriageLog(
            @Valid @RequestBody AiTriageCreateRequest request) {
        AiTriageLog triageLog = new AiTriageLog();
        triageLog.setSymptomsInput(request.symptomsInput());
        triageLog.setPredictedUrgency(request.predictedUrgency());
        triageLog.setRecommendedDepartment(request.recommendedDepartment());
        triageLog.setEstimatedWaitMins(request.estimatedWaitMins());
        triageLog.setConfidenceScore(request.confidenceScore());
        triageLog.setModelVersion(request.modelVersion());

        AiTriageLog saved = aiTriageService.saveTriageLog(
                triageLog, request.patientId(), request.appointmentId());
        return ResponseEntity.status(HttpStatus.CREATED).body(AiTriageResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAiTriage(authentication, #id)")
    public ResponseEntity<AiTriageResponse> getTriageLogById(@PathVariable Long id) {
        return ResponseEntity.ok(AiTriageResponse.from(aiTriageService.getTriageLogById(id)));
    }

    @GetMapping("/appointment/{appointmentId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #appointmentId)")
    public ResponseEntity<AiTriageResponse> getTriageLogByAppointmentId(
            @PathVariable Long appointmentId) {
        return ResponseEntity.ok(AiTriageResponse.from(
                aiTriageService.getTriageLogByAppointmentId(appointmentId)));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPatient(authentication, #patientId)")
    public ResponseEntity<PagedResponse<AiTriageResponse>> getPatientTriageLogs(
            @PathVariable Long patientId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AiTriageLog> page = aiTriageService.getPatientTriageLogs(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AiTriageResponse::from));
    }

    @GetMapping("/urgency/{urgency}")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR')")
    public ResponseEntity<PagedResponse<AiTriageResponse>> getTriageLogsByUrgency(
            @PathVariable TriageUrgency urgency,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AiTriageLog> page = aiTriageService.getTriageLogsByUrgency(urgency, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AiTriageResponse::from));
    }
}

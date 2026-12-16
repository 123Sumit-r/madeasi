package com.mediqueue.controller;

import com.mediqueue.dto.PagedResponse;
import com.mediqueue.dto.PatientConsentCreateRequest;
import com.mediqueue.dto.PatientConsentResponse;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.service.PatientConsentService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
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
@RequestMapping("/api/v1/patient-consents")
public class PatientConsentController {

    private final PatientConsentService patientConsentService;

    public PatientConsentController(PatientConsentService patientConsentService) {
        this.patientConsentService = patientConsentService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #request.patientId())")
    public ResponseEntity<PatientConsentResponse> grantConsent(
            @Valid @RequestBody PatientConsentCreateRequest request) {
        PatientConsent consent = new PatientConsent();
        consent.setConsentScope(request.consentScope());
        consent.setExpiresAt(request.expiresAt());

        PatientConsent saved = patientConsentService.grantConsent(
                consent, request.patientId(), request.hospitalId(), request.doctorId());
        return ResponseEntity.status(HttpStatus.CREATED).body(PatientConsentResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessConsent(authentication, #id)")
    public ResponseEntity<PatientConsentResponse> getConsentById(@PathVariable Long id) {
        return ResponseEntity.ok(
                PatientConsentResponse.from(patientConsentService.getConsentById(id)));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #patientId)")
    public ResponseEntity<PagedResponse<PatientConsentResponse>> getPatientConsents(
            @PathVariable Long patientId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<PatientConsent> page = patientConsentService.getPatientConsents(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, PatientConsentResponse::from));
    }

    @GetMapping("/patient/{patientId}/hospital/{hospitalId}/active")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #patientId) or @authz.isHospitalAdmin(authentication, #hospitalId) or @authz.isAnyDoctorAtHospital(authentication, #hospitalId)")
    public ResponseEntity<List<PatientConsentResponse>> getActiveConsentsForHospital(
            @PathVariable Long patientId,
            @PathVariable Long hospitalId) {
        List<PatientConsentResponse> response = patientConsentService
                .getActiveConsentsForHospital(patientId, hospitalId)
                .stream()
                .map(PatientConsentResponse::from)
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/hospital/{hospitalId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<PagedResponse<PatientConsentResponse>> getHospitalConsentsByStatus(
            @PathVariable Long hospitalId,
            @RequestParam ConsentStatus status,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<PatientConsent> page = patientConsentService.getHospitalConsentsByStatus(
                hospitalId, status, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, PatientConsentResponse::from));
    }

    @GetMapping("/check")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #patientId) or @authz.isHospitalAdmin(authentication, #hospitalId) or @authz.isAnyDoctorAtHospital(authentication, #hospitalId)")
    public ResponseEntity<Map<String, Boolean>> hasActiveConsent(
            @RequestParam Long patientId,
            @RequestParam Long hospitalId,
            @RequestParam(required = false) ConsentScope scope) {
        boolean active = scope != null
                ? patientConsentService.hasActiveConsentForScope(patientId, hospitalId, scope)
                : patientConsentService.hasActiveConsent(patientId, hospitalId);
        return ResponseEntity.ok(Map.of("hasActiveConsent", active));
    }

    @PatchMapping("/{id}/revoke")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isConsentPatientOwner(authentication, #id)")
    public ResponseEntity<PatientConsentResponse> revokeConsent(@PathVariable Long id) {
        return ResponseEntity.ok(
                PatientConsentResponse.from(patientConsentService.revokeConsent(id)));
    }
}

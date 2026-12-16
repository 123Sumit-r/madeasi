package com.mediqueue.controller;

import com.mediqueue.dto.PagedResponse;
import com.mediqueue.dto.PatientCreateRequest;
import com.mediqueue.dto.PatientResponse;
import com.mediqueue.dto.PatientUpdateRequest;
import com.mediqueue.entity.Patient;
import com.mediqueue.service.PatientService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/patients")
public class PatientController {

    private final PatientService patientService;

    public PatientController(PatientService patientService) {
        this.patientService = patientService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or (hasAnyRole('PATIENT', 'HOSPITAL_ADMIN') and @authz.isUserSelf(authentication, #request.userId()))")
    public ResponseEntity<PatientResponse> createPatient(
            @Valid @RequestBody PatientCreateRequest request) {
        Patient patient = new Patient();
        patient.setMadeasiHealthId(request.madeasiHealthId());
        patient.setFullName(request.fullName());
        patient.setDateOfBirth(request.dateOfBirth());
        patient.setGender(request.gender());
        patient.setBloodGroup(request.bloodGroup());
        patient.setEmergencyContactName(request.emergencyContactName());
        patient.setEmergencyContactPhone(request.emergencyContactPhone());
        patient.setAddress(request.address());
        patient.setAllergiesSummary(request.allergiesSummary());
        patient.setChronicConditions(request.chronicConditions());

        Patient saved = patientService.createPatient(patient, request.userId());
        return ResponseEntity.status(HttpStatus.CREATED).body(PatientResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPatient(authentication, #id)")
    public ResponseEntity<PatientResponse> getPatientById(@PathVariable Long id) {
        return ResponseEntity.ok(PatientResponse.from(patientService.getPatientById(id)));
    }

    @GetMapping("/health-id/{healthId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPatientByHealthId(authentication, #healthId)")
    public ResponseEntity<PatientResponse> getPatientByHealthId(@PathVariable String healthId) {
        return ResponseEntity.ok(PatientResponse.from(patientService.getPatientByHealthId(healthId)));
    }

    @GetMapping("/health-id/{healthId}/exists")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'LAB_STAFF')")
    public ResponseEntity<Map<String, Boolean>> existsByHealthId(@PathVariable String healthId) {
        return ResponseEntity.ok(Map.of("exists", patientService.existsByHealthId(healthId)));
    }

    @GetMapping("/user/{userId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #userId)")
    public ResponseEntity<PatientResponse> getPatientByUserId(@PathVariable Long userId) {
        return ResponseEntity.ok(PatientResponse.from(patientService.getPatientByUserId(userId)));
    }

    @GetMapping("/search")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR')")
    public ResponseEntity<PagedResponse<PatientResponse>> searchPatientsByName(
            @RequestParam String name,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Patient> page = patientService.searchPatientsByName(name, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, PatientResponse::from));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #id)")
    public ResponseEntity<PatientResponse> updatePatientProfile(
            @PathVariable Long id,
            @Valid @RequestBody PatientUpdateRequest request) {
        Patient details = new Patient();
        details.setFullName(request.fullName());
        details.setBloodGroup(request.bloodGroup());
        details.setEmergencyContactName(request.emergencyContactName());
        details.setEmergencyContactPhone(request.emergencyContactPhone());
        details.setAddress(request.address());
        details.setAllergiesSummary(request.allergiesSummary());
        details.setChronicConditions(request.chronicConditions());

        Patient updated = patientService.updatePatientProfile(id, details);
        return ResponseEntity.ok(PatientResponse.from(updated));
    }
}

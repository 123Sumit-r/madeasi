package com.mediqueue.controller;

import com.mediqueue.dto.BooleanFlagRequest;
import com.mediqueue.dto.DoctorCreateRequest;
import com.mediqueue.dto.DoctorResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.Doctor;
import com.mediqueue.service.DoctorService;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.core.env.Environment;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/doctors")
public class DoctorController {

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private com.mediqueue.security.DoctorScope scope;
    private final DoctorService doctorService;
    private final boolean local;

    public DoctorController(DoctorService doctorService, Environment environment) {
        this.doctorService = doctorService;
        this.local = environment.matchesProfiles("local & !beta");
    }

    @PostMapping
    @PreAuthorize("!@environment.matchesProfiles('local') and (hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #request.hospitalId()))")
    public ResponseEntity<DoctorResponse> registerDoctor(
            @Valid @RequestBody DoctorCreateRequest request) {
        Doctor doctor = new Doctor();
        doctor.setMedicalLicenseNo(request.medicalLicenseNo());
        doctor.setFullName(request.fullName());
        doctor.setSpecialization(request.specialization());
        doctor.setDepartment(request.department());
        doctor.setQualification(request.qualification());
        doctor.setExperienceYears(request.experienceYears() != null ? request.experienceYears() : 0);
        doctor.setConsultationFee(
                request.consultationFee() != null ? request.consultationFee() : BigDecimal.ZERO);
        doctor.setEmergencyPriorityFee(
                request.emergencyPriorityFee() != null
                        ? request.emergencyPriorityFee()
                        : BigDecimal.ZERO);
        doctor.setAvgConsultationMins(
                request.avgConsultationMins() != null ? request.avgConsultationMins() : 10);

        Doctor saved = doctorService.registerDoctor(doctor, request.userId(), request.hospitalId());
        return ResponseEntity.status(HttpStatus.CREATED).body(DoctorResponse.from(saved));
    }

    private DoctorResponse directoryEntry(Doctor doctor) {
        if (!local) return DoctorResponse.from(doctor);
        var auth = SecurityContextHolder.getContext().getAuthentication();
        boolean staff = auth != null && auth.getAuthorities().stream().anyMatch(a ->
                a.getAuthority().equals("ROLE_SYSTEM_ADMIN"));
        if (!staff && !scope.active(doctor.getId()))
            throw new com.mediqueue.exception.ResourceNotFoundException("Doctor","id",doctor.getId());
        return DoctorResponse.from(doctor, staff);
    }

    @GetMapping("/{id}")
    public ResponseEntity<DoctorResponse> getDoctorById(@PathVariable Long id) {
        return ResponseEntity.ok(directoryEntry(doctorService.getDoctorById(id)));
    }

    @GetMapping("/user/{userId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #userId)")
    public ResponseEntity<DoctorResponse> getDoctorByUserId(@PathVariable Long userId) {
        return ResponseEntity.ok(DoctorResponse.from(doctorService.getDoctorByUserId(userId)));
    }

    @GetMapping("/license/{medicalLicenseNo}")
    public ResponseEntity<DoctorResponse> getDoctorByMedicalLicenseNo(
            @PathVariable String medicalLicenseNo) {
        return ResponseEntity.ok(
                directoryEntry(doctorService.getDoctorByMedicalLicenseNo(medicalLicenseNo)));
    }

    @GetMapping("/hospital/{hospitalId}")
    public ResponseEntity<PagedResponse<DoctorResponse>> getDoctorsByHospital(
            @PathVariable Long hospitalId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Doctor> page = doctorService.getDoctorsByHospital(hospitalId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directoryEntry));
    }

    @GetMapping("/hospital/{hospitalId}/available")
    public ResponseEntity<List<DoctorResponse>> getAvailableDoctorsByHospital(
            @PathVariable Long hospitalId) {
        List<DoctorResponse> response = doctorService.getAvailableDoctorsByHospital(hospitalId)
                .stream()
                .map(this::directoryEntry)
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/hospital/{hospitalId}/department/{department}")
    public ResponseEntity<PagedResponse<DoctorResponse>> getAvailableDoctorsByDepartment(
            @PathVariable Long hospitalId,
            @PathVariable String department,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Doctor> page = doctorService.getAvailableDoctorsByHospitalAndDepartment(
                hospitalId, department, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directoryEntry));
    }

    @GetMapping("/search")
    public ResponseEntity<PagedResponse<DoctorResponse>> searchAvailableDoctorsBySpecialization(
            @RequestParam String specialization,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Doctor> page = doctorService.searchAvailableDoctorsBySpecialization(specialization, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directoryEntry));
    }

    @PatchMapping("/{id}/availability")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canManageDoctor(authentication, #id)")
    public ResponseEntity<DoctorResponse> updateAvailability(
            @PathVariable Long id,
            @Valid @RequestBody BooleanFlagRequest request) {
        Doctor updated = doctorService.updateAvailability(id, request.value());
        return ResponseEntity.ok(DoctorResponse.from(updated));
    }
}

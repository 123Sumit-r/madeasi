package com.mediqueue.controller;

import com.mediqueue.dto.HospitalBedCapacityUpdateRequest;
import com.mediqueue.dto.HospitalCreateRequest;
import com.mediqueue.dto.HospitalResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.service.HospitalService;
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
@RequestMapping("/api/v1/hospitals")
public class HospitalController {

    private final HospitalService hospitalService;
    private final boolean local;

    public HospitalController(HospitalService hospitalService,org.springframework.core.env.Environment environment) {
        this.hospitalService = hospitalService;
        this.local=environment.matchesProfiles("local");
    }

    private HospitalResponse directory(Hospital hospital) {
        var auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        return HospitalResponse.from(hospital,!local || auth.getAuthorities().stream()
                .anyMatch(a->a.getAuthority().equals("ROLE_SYSTEM_ADMIN")));
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or (!@environment.matchesProfiles('local') and hasRole('HOSPITAL_ADMIN') and #request.adminUserId() != null and @authz.isUserSelf(authentication, #request.adminUserId()))")
    public ResponseEntity<HospitalResponse> registerHospital(
            @Valid @RequestBody HospitalCreateRequest request) {
        Hospital hospital = new Hospital();
        hospital.setRegistrationNumber(request.registrationNumber());
        hospital.setName(request.name());
        hospital.setHospitalType(request.hospitalType());
        hospital.setEmail(request.email());
        hospital.setPhone(request.phone());
        hospital.setAddressLine(request.addressLine());
        hospital.setCity(request.city());
        hospital.setState(request.state());
        hospital.setPincode(request.pincode());
        hospital.setTotalBeds(request.totalBeds() != null ? request.totalBeds() : 0);
        hospital.setAvailableIcuBeds(request.availableIcuBeds() != null ? request.availableIcuBeds() : 0);
        if (request.emergencyAvailable() != null) {
            hospital.setEmergencyAvailable(request.emergencyAvailable());
        }

        Hospital saved = hospitalService.registerHospital(hospital, request.adminUserId());
        return ResponseEntity.status(HttpStatus.CREATED).body(HospitalResponse.from(saved));
    }

    @GetMapping("/{id}")
    public ResponseEntity<HospitalResponse> getHospitalById(@PathVariable Long id) {
        return ResponseEntity.ok(directory(hospitalService.getHospitalById(id)));
    }

    @GetMapping("/registration/{registrationNumber}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or !@environment.matchesProfiles('local')")
    public ResponseEntity<HospitalResponse> getHospitalByRegistrationNumber(
            @PathVariable String registrationNumber) {
        return ResponseEntity.ok(HospitalResponse.from(
                hospitalService.getHospitalByRegistrationNumber(registrationNumber)));
    }

    @GetMapping("/admin/{adminUserId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #adminUserId)")
    public ResponseEntity<List<HospitalResponse>> getHospitalsByAdminUser(
            @PathVariable Long adminUserId) {
        List<HospitalResponse> response = hospitalService.getHospitalsByAdminUser(adminUserId)
                .stream()
                .map(HospitalResponse::from)
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/city/{city}")
    public ResponseEntity<PagedResponse<HospitalResponse>> getHospitalsByCity(
            @PathVariable String city,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Hospital> page = hospitalService.getHospitalsByCity(city, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directory));
    }

    @GetMapping("/type/{hospitalType}")
    public ResponseEntity<PagedResponse<HospitalResponse>> getHospitalsByType(
            @PathVariable HospitalType hospitalType,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Hospital> page = hospitalService.getHospitalsByType(hospitalType, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directory));
    }

    @GetMapping("/emergency")
    public ResponseEntity<PagedResponse<HospitalResponse>> getEmergencyHospitals(
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Hospital> page = hospitalService.getEmergencyHospitals(pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directory));
    }

    @GetMapping("/search")
    public ResponseEntity<PagedResponse<HospitalResponse>> searchActiveHospitals(
            @RequestParam String name,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Hospital> page = hospitalService.searchActiveHospitalsByName(name, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, this::directory));
    }

    @PatchMapping("/{id}/beds")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #id)")
    public ResponseEntity<HospitalResponse> updateBedCapacity(
            @PathVariable Long id,
            @Valid @RequestBody HospitalBedCapacityUpdateRequest request) {
        Hospital updated = hospitalService.updateBedCapacity(
                id,
                request.totalBeds(),
                request.availableIcuBeds(),
                request.emergencyAvailable()
        );
        return ResponseEntity.ok(HospitalResponse.from(updated));
    }
}

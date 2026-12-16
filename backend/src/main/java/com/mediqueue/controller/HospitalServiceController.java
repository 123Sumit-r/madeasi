package com.mediqueue.controller;

import com.mediqueue.dto.HospitalServiceCreateRequest;
import com.mediqueue.dto.HospitalServiceResponse;
import com.mediqueue.dto.HospitalServiceUpdateRequest;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.HospitalService;
import com.mediqueue.service.HospitalServiceManagementService;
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
@RequestMapping("/api/v1/hospital-services")
public class HospitalServiceController {

    private final HospitalServiceManagementService hospitalServiceManagementService;

    public HospitalServiceController(
            HospitalServiceManagementService hospitalServiceManagementService) {
        this.hospitalServiceManagementService = hospitalServiceManagementService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #request.hospitalId())")
    public ResponseEntity<HospitalServiceResponse> createHospitalService(
            @Valid @RequestBody HospitalServiceCreateRequest request) {
        HospitalService service = new HospitalService();
        service.setServiceName(request.serviceName());
        service.setDepartment(request.department());
        if (request.isAvailable() != null) {
            service.setIsAvailable(request.isAvailable());
        }
        if (request.availableSlots() != null) {
            service.setAvailableSlots(request.availableSlots());
        }
        if (request.baseFee() != null) {
            service.setBaseFee(request.baseFee());
        }
        service.setOperatingHours(request.operatingHours());

        HospitalService saved = hospitalServiceManagementService.createHospitalService(
                service, request.hospitalId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(HospitalServiceResponse.from(saved));
    }

    @GetMapping("/{id}")
    public ResponseEntity<HospitalServiceResponse> getServiceById(@PathVariable Long id) {
        return ResponseEntity.ok(HospitalServiceResponse.from(
                hospitalServiceManagementService.getServiceById(id)));
    }

    @GetMapping("/hospital/{hospitalId}/by-name")
    public ResponseEntity<HospitalServiceResponse> getServiceByHospitalAndName(
            @PathVariable Long hospitalId,
            @RequestParam String serviceName) {
        return ResponseEntity.ok(HospitalServiceResponse.from(
                hospitalServiceManagementService.getServiceByHospitalAndName(
                        hospitalId, serviceName)));
    }

    @GetMapping("/hospital/{hospitalId}/available")
    public ResponseEntity<List<HospitalServiceResponse>> getAvailableServicesByHospital(
            @PathVariable Long hospitalId) {
        List<HospitalServiceResponse> response = hospitalServiceManagementService
                .getAvailableServicesByHospital(hospitalId)
                .stream()
                .map(HospitalServiceResponse::from)
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/hospital/{hospitalId}")
    public ResponseEntity<PagedResponse<HospitalServiceResponse>> getServicesByHospital(
            @PathVariable Long hospitalId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<HospitalService> page = hospitalServiceManagementService.getServicesByHospital(
                hospitalId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, HospitalServiceResponse::from));
    }

    @GetMapping("/hospital/{hospitalId}/department/{department}")
    public ResponseEntity<PagedResponse<HospitalServiceResponse>> getAvailableServicesByDepartment(
            @PathVariable Long hospitalId,
            @PathVariable String department,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<HospitalService> page = hospitalServiceManagementService
                .getAvailableServicesByDepartment(hospitalId, department, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, HospitalServiceResponse::from));
    }

    @PatchMapping("/{id}/availability")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canManageHospitalService(authentication, #id)")
    public ResponseEntity<HospitalServiceResponse> updateAvailabilityAndSlots(
            @PathVariable Long id,
            @Valid @RequestBody HospitalServiceUpdateRequest request) {
        HospitalService updated = hospitalServiceManagementService.updateAvailabilityAndSlots(
                id,
                request.available(),
                request.availableSlots(),
                request.baseFee()
        );
        return ResponseEntity.ok(HospitalServiceResponse.from(updated));
    }
}

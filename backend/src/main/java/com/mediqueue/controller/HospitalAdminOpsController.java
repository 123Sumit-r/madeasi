package com.mediqueue.controller;

import com.mediqueue.service.HospitalOperationsService;
import com.mediqueue.service.HospitalOperationsService.CreateReceptionistRequest;
import com.mediqueue.service.HospitalOperationsService.CreateReceptionistResult;
import com.mediqueue.service.HospitalOperationsService.OperationalPolicyDto;
import com.mediqueue.service.HospitalOperationsService.OperationalPolicyUpdateRequest;
import com.mediqueue.service.HospitalOperationsService.ReceptionistSummary;
import com.mediqueue.service.HospitalOperationsService.ResetAccessRequest;
import com.mediqueue.service.HospitalOperationsService.ResetAccessResult;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@org.springframework.context.annotation.Profile("local & !beta")
@RestController
@RequestMapping("/api/v1/hospital-admin")
public class HospitalAdminOpsController {

    public record StatusToggleRequest(@NotNull(message = "active is required") Boolean active) {
    }

    private final HospitalOperationsService operations;

    public HospitalAdminOpsController(HospitalOperationsService operations) {
        this.operations = operations;
    }

    @GetMapping("/my-hospital")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public ResponseEntity<Map<String, Object>> myHospital(Principal principal) {
        return ResponseEntity.ok(operations.myHospital(principal.getName()));
    }

    @GetMapping("/{hospitalId}/receptionists")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<List<ReceptionistSummary>> listReceptionists(@PathVariable long hospitalId) {
        return ResponseEntity.ok(operations.listReceptionists(hospitalId));
    }

    @PostMapping("/{hospitalId}/receptionists")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<CreateReceptionistResult> createReceptionist(
            Principal principal,
            @PathVariable long hospitalId,
            @Valid @RequestBody CreateReceptionistRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(operations.createReceptionist(principal.getName(), hospitalId, request));
    }

    @PatchMapping("/{hospitalId}/receptionists/{receptionistId}/status")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<ReceptionistSummary> updateReceptionistStatus(
            Principal principal,
            @PathVariable long hospitalId,
            @PathVariable long receptionistId,
            @Valid @RequestBody StatusToggleRequest request) {
        return ResponseEntity.ok(operations.updateReceptionistStatus(
                principal.getName(), hospitalId, receptionistId, Boolean.TRUE.equals(request.active())));
    }

    @PostMapping("/{hospitalId}/receptionists/{receptionistId}/reset-access")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<ResetAccessResult> resetReceptionistAccess(
            Principal principal,
            @PathVariable long hospitalId,
            @PathVariable long receptionistId,
            @RequestBody(required = false) ResetAccessRequest request) {
        boolean sendMail = request != null && Boolean.TRUE.equals(request.sendEmailNotice());
        return ResponseEntity.ok(operations.resetReceptionistAccess(
                principal.getName(), hospitalId, receptionistId, sendMail));
    }

    @GetMapping("/{hospitalId}/receptionists/activity")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<List<Map<String, Object>>> receptionistActivity(
            @PathVariable long hospitalId,
            @RequestParam(required = false) Long userId) {
        return ResponseEntity.ok(operations.receptionistActivity(hospitalId, userId));
    }

    @GetMapping("/{hospitalId}/policy")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<OperationalPolicyDto> getPolicy(@PathVariable long hospitalId) {
        return ResponseEntity.ok(operations.getPolicy(hospitalId));
    }

    @PutMapping("/{hospitalId}/policy")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<OperationalPolicyDto> updatePolicy(
            Principal principal,
            @PathVariable long hospitalId,
            @Valid @RequestBody OperationalPolicyUpdateRequest request) {
        return ResponseEntity.ok(operations.updatePolicy(principal.getName(), hospitalId, request));
    }

    @GetMapping("/{hospitalId}/statistics")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN') and @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<Map<String, Object>> statistics(
            @PathVariable long hospitalId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(operations.statistics(hospitalId, date));
    }
}

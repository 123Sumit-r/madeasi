package com.mediqueue.controller;

import com.mediqueue.dto.AuditLogCreateRequest;
import com.mediqueue.dto.AuditLogResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.enums.AuditAction;
import com.mediqueue.service.AuditLogService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/audit-logs")
@PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN')")
public class AuditLogController {

    private final AuditLogService auditLogService;

    public AuditLogController(AuditLogService auditLogService) {
        this.auditLogService = auditLogService;
    }

    @PostMapping
    public ResponseEntity<AuditLogResponse> recordAuditLog(
            @Valid @RequestBody AuditLogCreateRequest request) {
        AuditLog auditLog = new AuditLog();
        auditLog.setTargetTable(request.targetTable());
        auditLog.setTargetRecordId(request.targetRecordId());
        auditLog.setAction(request.action());
        auditLog.setIpAddress(request.ipAddress());
        auditLog.setUserAgent(request.userAgent());
        auditLog.setDetailsJson(request.detailsJson());

        AuditLog saved = auditLogService.recordAuditLog(
                auditLog, request.actorUserId(), request.patientId());
        return ResponseEntity.status(HttpStatus.CREATED).body(AuditLogResponse.from(saved));
    }

    @GetMapping("/{id}")
    public ResponseEntity<AuditLogResponse> getAuditLogById(@PathVariable Long id) {
        return ResponseEntity.ok(AuditLogResponse.from(auditLogService.getAuditLogById(id)));
    }

    @GetMapping("/patient/{patientId}")
    public ResponseEntity<PagedResponse<AuditLogResponse>> getPatientAuditLogs(
            @PathVariable Long patientId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AuditLog> page = auditLogService.getPatientAuditLogs(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AuditLogResponse::from));
    }

    @GetMapping("/actor/{actorUserId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #actorUserId)")
    public ResponseEntity<PagedResponse<AuditLogResponse>> getActorAuditLogs(
            @PathVariable Long actorUserId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AuditLog> page = auditLogService.getActorAuditLogs(actorUserId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AuditLogResponse::from));
    }

    @GetMapping("/target")
    public ResponseEntity<PagedResponse<AuditLogResponse>> getAuditLogsByTarget(
            @RequestParam String targetTable,
            @RequestParam Long targetRecordId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AuditLog> page = auditLogService.getAuditLogsByTarget(
                targetTable, targetRecordId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AuditLogResponse::from));
    }

    @GetMapping("/action/{action}")
    public ResponseEntity<PagedResponse<AuditLogResponse>> getAuditLogsByAction(
            @PathVariable AuditAction action,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<AuditLog> page = auditLogService.getAuditLogsByAction(action, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AuditLogResponse::from));
    }
}

package com.mediqueue.service;

import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.enums.AuditAction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface AuditLogService {

    AuditLog recordAuditLog(AuditLog auditLog, Long actorUserId, Long patientId);

    AuditLog getAuditLogById(Long id);

    Page<AuditLog> getPatientAuditLogs(Long patientId, Pageable pageable);

    Page<AuditLog> getActorAuditLogs(Long actorUserId, Pageable pageable);

    Page<AuditLog> getAuditLogsByTarget(
            String targetTable,
            Long targetRecordId,
            Pageable pageable
    );

    Page<AuditLog> getAuditLogsByAction(AuditAction action, Pageable pageable);
}

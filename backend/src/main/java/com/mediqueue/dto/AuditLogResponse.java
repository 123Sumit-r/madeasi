package com.mediqueue.dto;

import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.enums.AuditAction;
import java.time.OffsetDateTime;
import java.util.Map;

public record AuditLogResponse(
        Long id,
        Long actorUserId,
        Long patientId,
        String targetTable,
        Long targetRecordId,
        AuditAction action,
        String ipAddress,
        String userAgent,
        Map<String, Object> detailsJson,
        OffsetDateTime createdAt
) {
    public static AuditLogResponse from(AuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getActorUser() != null ? log.getActorUser().getId() : null,
                log.getPatient() != null ? log.getPatient().getId() : null,
                log.getTargetTable(),
                log.getTargetRecordId(),
                log.getAction(),
                log.getIpAddress(),
                log.getUserAgent(),
                log.getDetailsJson(),
                log.getCreatedAt()
        );
    }
}

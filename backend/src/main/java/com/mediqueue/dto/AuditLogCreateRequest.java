package com.mediqueue.dto;

import com.mediqueue.entity.enums.AuditAction;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;

public record AuditLogCreateRequest(
        Long actorUserId,
        Long patientId,

        @NotBlank(message = "Target table is required")
        @Size(max = 60)
        String targetTable,

        Long targetRecordId,

        @NotNull(message = "Audit action is required")
        AuditAction action,

        @Size(max = 45)
        String ipAddress,

        String userAgent,
        Map<String, Object> detailsJson
) {
}

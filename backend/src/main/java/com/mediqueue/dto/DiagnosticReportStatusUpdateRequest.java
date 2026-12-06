package com.mediqueue.dto;

import com.mediqueue.entity.enums.ReportStatus;
import jakarta.validation.constraints.NotNull;

public record DiagnosticReportStatusUpdateRequest(
        @NotNull(message = "Report status is required")
        ReportStatus status,

        String findingsSummary
) {
}

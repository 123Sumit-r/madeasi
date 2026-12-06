package com.mediqueue.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record AppointmentPriorityUpdateRequest(
        @NotNull(message = "Emergency priority flag is required")
        Boolean emergencyPriority,

        @Min(value = 1, message = "Priority level must be between 1 and 5")
        @Max(value = 5, message = "Priority level must be between 1 and 5")
        Short priorityLevel
) {
}

package com.mediqueue.dto;

import com.mediqueue.entity.enums.AppointmentStatus;
import jakarta.validation.constraints.NotNull;

public record AppointmentStatusUpdateRequest(
        @NotNull(message = "Appointment status is required")
        AppointmentStatus status
) {
}

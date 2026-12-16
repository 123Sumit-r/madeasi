package com.mediqueue.dto;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalTime;

public record AppointmentRescheduleRequest(
        @NotNull(message = "Appointment date is required") LocalDate appointmentDate,
        @NotNull(message = "Slot time is required") LocalTime slotTime
) {
}

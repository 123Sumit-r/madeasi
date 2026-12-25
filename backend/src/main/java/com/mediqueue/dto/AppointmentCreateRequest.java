package com.mediqueue.dto;

import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.entity.enums.BookingSource;
import com.mediqueue.entity.enums.PatientVisitType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalTime;

public record AppointmentCreateRequest(
        @NotNull(message = "Patient ID is required")
        Long patientId,

        @NotNull(message = "Doctor ID is required")
        Long doctorId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        @NotNull(message = "Appointment date is required")
        LocalDate appointmentDate,

        LocalTime slotTime,

        @Min(value = 1, message = "Token number must be positive")
        Integer tokenNumber,

        AppointmentType appointmentType,

        Boolean isEmergencyPriority,

        @Min(value = 1, message = "Priority level must be between 1 and 5")
        @Max(value = 5, message = "Priority level must be between 1 and 5")
        Short priorityLevel,

        String chiefComplaint,

        @Min(value = 0, message = "Estimated wait minutes cannot be negative")
        Integer estimatedWaitMins,

        BookingSource bookingSource,

        PatientVisitType visitType,

        Long followUpId
) {
    public AppointmentCreateRequest(
            Long patientId,
            Long doctorId,
            Long hospitalId,
            LocalDate appointmentDate,
            LocalTime slotTime,
            Integer tokenNumber,
            AppointmentType appointmentType,
            Boolean isEmergencyPriority,
            Short priorityLevel,
            String chiefComplaint,
            Integer estimatedWaitMins) {
        this(patientId, doctorId, hospitalId, appointmentDate, slotTime, tokenNumber,
                appointmentType, isEmergencyPriority, priorityLevel, chiefComplaint, estimatedWaitMins, null, null, null);
    }

    public AppointmentCreateRequest(
            Long patientId,
            Long doctorId,
            Long hospitalId,
            LocalDate appointmentDate,
            LocalTime slotTime,
            Integer tokenNumber,
            AppointmentType appointmentType,
            Boolean isEmergencyPriority,
            Short priorityLevel,
            String chiefComplaint,
            Integer estimatedWaitMins,
            BookingSource bookingSource,
            PatientVisitType visitType) {
        this(patientId, doctorId, hospitalId, appointmentDate, slotTime, tokenNumber,
                appointmentType, isEmergencyPriority, priorityLevel, chiefComplaint, estimatedWaitMins,
                bookingSource, visitType, null);
    }
}

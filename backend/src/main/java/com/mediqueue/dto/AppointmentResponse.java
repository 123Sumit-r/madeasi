package com.mediqueue.dto;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.AppointmentType;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

public record AppointmentResponse(
        Long id,
        Long patientId,
        Long doctorId,
        Long hospitalId,
        LocalDate appointmentDate,
        LocalTime slotTime,
        Integer tokenNumber,
        AppointmentType appointmentType,
        Boolean isEmergencyPriority,
        Short priorityLevel,
        AppointmentStatus status,
        String chiefComplaint,
        Integer estimatedWaitMins,
        OffsetDateTime checkedInAt,
        OffsetDateTime completedAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static AppointmentResponse from(Appointment appointment) {
        return new AppointmentResponse(
                appointment.getId(),
                appointment.getPatient() != null ? appointment.getPatient().getId() : null,
                appointment.getDoctor() != null ? appointment.getDoctor().getId() : null,
                appointment.getHospital() != null ? appointment.getHospital().getId() : null,
                appointment.getAppointmentDate(),
                appointment.getSlotTime(),
                appointment.getTokenNumber(),
                appointment.getAppointmentType(),
                appointment.getIsEmergencyPriority(),
                appointment.getPriorityLevel(),
                appointment.getStatus(),
                appointment.getChiefComplaint(),
                appointment.getEstimatedWaitMins(),
                appointment.getCheckedInAt(),
                appointment.getCompletedAt(),
                appointment.getCreatedAt(),
                appointment.getUpdatedAt()
        );
    }
}

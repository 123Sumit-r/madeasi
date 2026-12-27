package com.mediqueue.dto;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.entity.enums.BookingSource;
import com.mediqueue.entity.enums.PatientVisitType;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

public record AppointmentResponse(
        Long id,
        Long patientId,
        String assignedPatient,
        Long doctorId,
        Long hospitalId,
        LocalDate appointmentDate,
        LocalTime slotTime,
        Integer tokenNumber,
        String queueToken,
        AppointmentType appointmentType,
        BookingSource bookingSource,
        PatientVisitType visitType,
        Boolean isEmergencyPriority,
        Short priorityLevel,
        AppointmentStatus status,
        String chiefComplaint,
        Integer estimatedWaitMins,
        OffsetDateTime checkedInAt,
        OffsetDateTime calledAt,
        OffsetDateTime consultationStartedAt,
        OffsetDateTime consultationCompletedAt,
        OffsetDateTime visitCompletedAt,
        OffsetDateTime completedAt,
        Boolean isLateArrival,
        String lateAdjustmentNote,
        Long followUpId,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static AppointmentResponse from(Appointment appointment) {
        var auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        boolean patient=auth!=null && auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_PATIENT"));
        boolean assigned=auth!=null && auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_DOCTOR"))
                && (appointment.getStatus()==AppointmentStatus.CALLED || appointment.getStatus()==AppointmentStatus.IN_CONSULTATION)
                && appointment.getPatient()!=null && org.hibernate.Hibernate.isInitialized(appointment.getPatient());
        boolean hide=auth!=null && auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_DOCTOR"))
                && !assigned;
        return new AppointmentResponse(
                appointment.getId(),
                !hide && appointment.getPatient() != null ? appointment.getPatient().getId() : null,
                assigned ? appointment.getPatient().getFullName() : null,
                appointment.getDoctor() != null ? appointment.getDoctor().getId() : null,
                appointment.getHospital() != null ? appointment.getHospital().getId() : null,
                appointment.getAppointmentDate(),
                appointment.getSlotTime(),
                appointment.getTokenNumber(),
                appointment.getQueueToken(),
                appointment.getAppointmentType(),
                appointment.getBookingSource(),
                appointment.getVisitType(),
                appointment.getIsEmergencyPriority(),
                appointment.getPriorityLevel(),
                appointment.getStatus(),
                patient ? appointment.getChiefComplaint() : null,
                appointment.getEstimatedWaitMins(),
                appointment.getCheckedInAt(),
                appointment.getCalledAt(),
                appointment.getConsultationStartedAt(),
                appointment.getConsultationCompletedAt(),
                appointment.getVisitCompletedAt(),
                appointment.getCompletedAt(),
                appointment.getIsLateArrival(),
                null, // operational review notes stay at reception
                hide ? null : appointment.getFollowUpId(),
                appointment.getCreatedAt(),
                appointment.getUpdatedAt()
        );
    }
}

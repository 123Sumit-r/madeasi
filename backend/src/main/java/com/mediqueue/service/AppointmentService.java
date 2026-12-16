package com.mediqueue.service;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.enums.AppointmentStatus;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface AppointmentService {

    Appointment createAppointment(
            Appointment appointment,
            Long patientId,
            Long doctorId,
            Long hospitalId
    );

    Appointment getAppointmentById(Long id);

    Page<Appointment> getPatientAppointments(Long patientId, Pageable pageable);

    List<Appointment> getDoctorQueue(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            boolean activeOnly
    );

    Page<Appointment> getHospitalAppointmentsByDate(
            Long hospitalId,
            LocalDate appointmentDate,
            Pageable pageable
    );

    Appointment updateAppointmentStatus(Long id, AppointmentStatus status);

    Appointment updateAppointmentPriority(Long id, boolean emergencyPriority, Short priorityLevel);

    long countDoctorAppointmentsByStatus(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            AppointmentStatus status
    );

    List<LocalTime> getAvailableSlots(Long hospitalId, Long doctorId, LocalDate appointmentDate);

    Appointment cancelAppointment(Long id);

    Appointment rescheduleAppointment(Long id, LocalDate appointmentDate, LocalTime slotTime);
}

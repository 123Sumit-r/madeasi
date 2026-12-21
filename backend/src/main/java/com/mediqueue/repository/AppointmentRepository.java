package com.mediqueue.repository;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.enums.AppointmentStatus;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    List<Appointment> findByPatientUserIdAndStatusOrderByAppointmentDateAscSlotTimeAsc(
            Long userId, AppointmentStatus status);

    List<Appointment> findByDoctorIdAndAppointmentDateGreaterThanEqualAndStatusIn(
            Long doctorId, LocalDate date, Collection<AppointmentStatus> statuses);

    Page<Appointment> findByPatientIdOrderByAppointmentDateDescCreatedAtDesc(
            Long patientId,
            Pageable pageable
    );

    List<Appointment> findByHospitalIdAndDoctorIdAndAppointmentDateOrderByPriorityLevelAscTokenNumberAsc(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate
    );

    List<Appointment> findByHospitalIdAndDoctorIdAndAppointmentDateAndStatusInOrderByPriorityLevelAscTokenNumberAsc(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            Collection<AppointmentStatus> statuses
    );

    Page<Appointment> findByHospitalIdAndAppointmentDateOrderByCreatedAtDesc(
            Long hospitalId,
            LocalDate appointmentDate,
            Pageable pageable
    );

    Optional<Appointment> findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate
    );

    boolean existsByHospitalIdAndDoctorIdAndAppointmentDateAndTokenNumber(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            Integer tokenNumber
    );

    boolean existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNot(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            java.time.LocalTime slotTime,
            AppointmentStatus status
    );

    boolean existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNotAndIdNot(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            java.time.LocalTime slotTime,
            AppointmentStatus status,
            Long id
    );

    boolean existsByPatientIdAndDoctorIdAndStatusIn(
            Long patientId, Long doctorId, Collection<AppointmentStatus> statuses);

    List<Appointment> findByHospitalIdAndDoctorIdAndAppointmentDateOrderBySlotTimeAsc(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate
    );

    long countByHospitalIdAndDoctorIdAndAppointmentDateAndStatus(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            AppointmentStatus status
    );
}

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
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"doctor", "hospital"})
    @org.springframework.data.jpa.repository.Query("""
            select a from Appointment a where a.patient.user.id=:userId and
              (a.status=com.mediqueue.entity.enums.AppointmentStatus.EMERGENCY_LEAVE or
                (a.appointmentDate>=:today and a.status in :active))
            order by a.appointmentDate,a.slotTime,a.id
            """)
    List<Appointment> upcoming(Long userId, LocalDate today, Collection<AppointmentStatus> active);

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"doctor", "hospital"})
    @org.springframework.data.jpa.repository.Query("""
            select a from Appointment a where a.patient.user.id=:userId and
              a.status<>com.mediqueue.entity.enums.AppointmentStatus.EMERGENCY_LEAVE and
              (a.appointmentDate<:today or a.status not in :active)
            order by a.appointmentDate desc,a.slotTime desc,a.id desc
            """)
    Page<Appointment> history(Long userId, LocalDate today, Collection<AppointmentStatus> active, Pageable pageable);

    List<Appointment> findByPatientUserIdOrderByAppointmentDateDescCreatedAtDesc(Long userId, Pageable pageable);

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

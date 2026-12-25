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
import org.springframework.data.jpa.repository.Query;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"doctor", "hospital"})
    @org.springframework.data.jpa.repository.Query("""
            select a from Appointment a where (a.patient.user.id=:userId or a.bookedByUserId=:userId) and
              (a.status=com.mediqueue.entity.enums.AppointmentStatus.EMERGENCY_LEAVE or
                (a.appointmentDate>=:today and a.status in :active))
            order by a.appointmentDate,a.slotTime,a.id
            """)
    List<Appointment> upcoming(Long userId, LocalDate today, Collection<AppointmentStatus> active);

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"doctor", "hospital"})
    @org.springframework.data.jpa.repository.Query("""
            select a from Appointment a where (a.patient.user.id=:userId or a.bookedByUserId=:userId) and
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

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"patient"})
    List<Appointment> findByHospitalIdAndDoctorIdAndAppointmentDateOrderByPriorityLevelAscTokenNumberAsc(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate
    );

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"patient"})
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

    @Query(value = """
            SELECT * FROM appointments
            WHERE hospital_id = ?1 AND doctor_id = ?2 AND appointment_date = ?3 AND token_number IS NOT NULL
            ORDER BY token_number DESC
            LIMIT 1
            """, nativeQuery = true)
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

    @Query("""
            SELECT (COUNT(a) > 0) FROM Appointment a
            WHERE a.hospital.id = ?1 AND a.doctor.id = ?2
              AND a.appointmentDate = ?3 AND a.slotTime = ?4
              AND a.status <> ?5
              AND (a.status <> com.mediqueue.entity.enums.AppointmentStatus.NO_SHOW OR a.holdNoShowSlot=true)
              AND a.status <> com.mediqueue.entity.enums.AppointmentStatus.RESCHEDULED
            """)
    boolean existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNot(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            java.time.LocalTime slotTime,
            AppointmentStatus status
    );

    @Query("""
            SELECT (COUNT(a) > 0) FROM Appointment a
            WHERE a.hospital.id = ?1 AND a.doctor.id = ?2
              AND a.appointmentDate = ?3 AND a.slotTime = ?4
              AND a.status <> ?5
              AND (a.status <> com.mediqueue.entity.enums.AppointmentStatus.NO_SHOW OR a.holdNoShowSlot=true)
              AND a.status <> com.mediqueue.entity.enums.AppointmentStatus.RESCHEDULED
              AND a.id <> ?6
            """)
    boolean existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNotAndIdNot(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            java.time.LocalTime slotTime,
            AppointmentStatus status,
            Long id
    );

    @Query("""
            SELECT (COUNT(a) > 0) FROM Appointment a
            WHERE a.patient.id = ?1
              AND a.appointmentDate = ?2 AND a.slotTime = ?3
              AND a.status NOT IN (
                  com.mediqueue.entity.enums.AppointmentStatus.CANCELLED,
                  com.mediqueue.entity.enums.AppointmentStatus.NO_SHOW,
                  com.mediqueue.entity.enums.AppointmentStatus.RESCHEDULED
              )
            """)
    boolean existsActivePatientSlot(Long patientId, LocalDate appointmentDate, java.time.LocalTime slotTime);

    @Query("""
            SELECT (COUNT(a) > 0) FROM Appointment a
            WHERE a.patient.id = ?1
              AND a.appointmentDate = ?2 AND a.slotTime = ?3
              AND a.id <> ?4
              AND a.status NOT IN (
                  com.mediqueue.entity.enums.AppointmentStatus.CANCELLED,
                  com.mediqueue.entity.enums.AppointmentStatus.NO_SHOW,
                  com.mediqueue.entity.enums.AppointmentStatus.RESCHEDULED
              )
            """)
    boolean existsActivePatientSlotOther(
            Long patientId, LocalDate appointmentDate, java.time.LocalTime slotTime, Long appointmentId);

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

    Optional<Appointment> findByIdAndHospitalId(Long id, Long hospitalId);

    List<Appointment> findByHospitalIdAndAppointmentDateOrderBySlotTimeAscTokenNumberAscIdAsc(
            Long hospitalId,
            LocalDate appointmentDate
    );

    List<Appointment> findByHospitalIdAndDoctorIdAndAppointmentDateOrderByPriorityLevelAscTokenNumberAscSlotTimeAscIdAsc(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate
    );
}

package com.mediqueue.repository;

import com.mediqueue.entity.HealthRecord;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HealthRecordRepository extends JpaRepository<HealthRecord, Long> {

    Optional<HealthRecord> findByRecordCode(String recordCode);

    boolean existsByRecordCode(String recordCode);

    Optional<HealthRecord> findByAppointmentId(Long appointmentId);

    Page<HealthRecord> findByPatientIdOrderByVisitDateDesc(Long patientId, Pageable pageable);

    Page<HealthRecord> findByPatientIdAndHospitalIdOrderByVisitDateDesc(
            Long patientId,
            Long hospitalId,
            Pageable pageable
    );

    Page<HealthRecord> findByDoctorIdOrderByVisitDateDesc(Long doctorId, Pageable pageable);
}

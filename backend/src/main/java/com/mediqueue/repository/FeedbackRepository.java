package com.mediqueue.repository;

import com.mediqueue.entity.Feedback;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeedbackRepository extends JpaRepository<Feedback, Long> {

    Optional<Feedback> findByAppointmentId(Long appointmentId);

    boolean existsByAppointmentId(Long appointmentId);

    Page<Feedback> findByHospitalIdOrderByCreatedAtDesc(Long hospitalId, Pageable pageable);

    Page<Feedback> findByDoctorIdOrderByCreatedAtDesc(Long doctorId, Pageable pageable);

    Page<Feedback> findByPatientIdOrderByCreatedAtDesc(Long patientId, Pageable pageable);
}

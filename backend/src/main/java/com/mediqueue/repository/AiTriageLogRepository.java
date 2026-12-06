package com.mediqueue.repository;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.enums.TriageUrgency;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiTriageLogRepository extends JpaRepository<AiTriageLog, Long> {

    Page<AiTriageLog> findByPatientIdOrderByCreatedAtDesc(Long patientId, Pageable pageable);

    Optional<AiTriageLog> findByAppointmentId(Long appointmentId);

    Page<AiTriageLog> findByPredictedUrgencyOrderByCreatedAtDesc(
            TriageUrgency predictedUrgency,
            Pageable pageable
    );
}

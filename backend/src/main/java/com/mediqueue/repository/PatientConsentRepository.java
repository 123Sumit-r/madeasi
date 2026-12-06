package com.mediqueue.repository;

import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PatientConsentRepository extends JpaRepository<PatientConsent, Long> {

    Page<PatientConsent> findByPatientIdOrderByGrantedAtDesc(Long patientId, Pageable pageable);

    List<PatientConsent> findByPatientIdAndHospitalIdAndStatus(
            Long patientId,
            Long hospitalId,
            ConsentStatus status
    );

    Optional<PatientConsent> findFirstByPatientIdAndHospitalIdAndConsentScopeAndStatusOrderByGrantedAtDesc(
            Long patientId,
            Long hospitalId,
            ConsentScope consentScope,
            ConsentStatus status
    );

    boolean existsByPatientIdAndHospitalIdAndStatus(
            Long patientId,
            Long hospitalId,
            ConsentStatus status
    );

    Page<PatientConsent> findByHospitalIdAndStatusOrderByGrantedAtDesc(
            Long hospitalId,
            ConsentStatus status,
            Pageable pageable
    );
}

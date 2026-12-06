package com.mediqueue.service;

import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface PatientConsentService {

    PatientConsent grantConsent(
            PatientConsent consent,
            Long patientId,
            Long hospitalId,
            Long doctorId
    );

    PatientConsent getConsentById(Long id);

    Page<PatientConsent> getPatientConsents(Long patientId, Pageable pageable);

    List<PatientConsent> getActiveConsentsForHospital(Long patientId, Long hospitalId);

    Page<PatientConsent> getHospitalConsentsByStatus(
            Long hospitalId,
            ConsentStatus status,
            Pageable pageable
    );

    boolean hasActiveConsent(Long patientId, Long hospitalId);

    boolean hasActiveConsentForScope(Long patientId, Long hospitalId, ConsentScope scope);

    PatientConsent revokeConsent(Long id);
}

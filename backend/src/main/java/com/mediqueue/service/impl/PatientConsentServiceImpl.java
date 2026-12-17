package com.mediqueue.service.impl;

import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientConsentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.PatientConsentService;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class PatientConsentServiceImpl implements PatientConsentService {

    private final PatientConsentRepository patientConsentRepository;
    private final PatientRepository patientRepository;
    private final HospitalRepository hospitalRepository;
    private final DoctorRepository doctorRepository;

    public PatientConsentServiceImpl(
            PatientConsentRepository patientConsentRepository,
            PatientRepository patientRepository,
            HospitalRepository hospitalRepository,
            DoctorRepository doctorRepository) {
        this.patientConsentRepository = patientConsentRepository;
        this.patientRepository = patientRepository;
        this.hospitalRepository = hospitalRepository;
        this.doctorRepository = doctorRepository;
    }

    @Override
    @Transactional
    public PatientConsent grantConsent(
            PatientConsent consent,
            Long patientId,
            Long hospitalId,
            Long doctorId) {
        if (consent == null || patientId == null || hospitalId == null) {
            throw new InvalidOperationException("Consent details, patientId, and hospitalId are required");
        }
        if (consent.getConsentScope() == null) {
            throw new InvalidOperationException("Consent scope is required");
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));

        if (doctorId != null) {
            Doctor doctor = doctorRepository.findById(doctorId)
                    .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", doctorId));
            if (doctor.getHospital() == null || !hospitalId.equals(doctor.getHospital().getId())) {
                throw new InvalidOperationException("Doctor does not belong to this hospital");
            }
            consent.setDoctor(doctor);
        }

        consent.setPatient(patient);
        consent.setHospital(hospital);
        consent.setStatus(ConsentStatus.GRANTED);
        return patientConsentRepository.save(consent);
    }

    @Override
    public PatientConsent getConsentById(Long id) {
        return patientConsentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("PatientConsent", "id", id));
    }

    @Override
    public Page<PatientConsent> getPatientConsents(Long patientId, Pageable pageable) {
        return patientConsentRepository.findByPatientIdOrderByGrantedAtDesc(patientId, pageable);
    }

    @Override
    public List<PatientConsent> getActiveConsentsForHospital(Long patientId, Long hospitalId) {
        OffsetDateTime now = OffsetDateTime.now();
        return patientConsentRepository.findByPatientIdAndHospitalIdAndStatus(
                patientId, hospitalId, ConsentStatus.GRANTED).stream()
                .filter(c -> c.isActiveAt(now)).toList();
    }

    @Override
    public Page<PatientConsent> getHospitalConsentsByStatus(
            Long hospitalId,
            ConsentStatus status,
            Pageable pageable) {
        return patientConsentRepository.findByHospitalIdAndStatusOrderByGrantedAtDesc(
                hospitalId, status, pageable);
    }

    @Override
    public boolean hasActiveConsent(Long patientId, Long hospitalId) {
        return !getActiveConsentsForHospital(patientId, hospitalId).isEmpty();
    }

    @Override
    public boolean hasActiveConsentForScope(
            Long patientId,
            Long hospitalId,
            ConsentScope scope) {
        return patientConsentRepository
                .findFirstByPatientIdAndHospitalIdAndConsentScopeAndStatusOrderByGrantedAtDesc(
                        patientId, hospitalId, scope, ConsentStatus.GRANTED)
                .filter(c -> c.isActiveAt(OffsetDateTime.now()))
                .isPresent();
    }

    @Override
    @Transactional
    public PatientConsent revokeConsent(Long id) {
        PatientConsent consent = getConsentById(id);
        consent.setStatus(ConsentStatus.REVOKED);
        consent.setRevokedAt(OffsetDateTime.now());
        return patientConsentRepository.save(consent);
    }
}

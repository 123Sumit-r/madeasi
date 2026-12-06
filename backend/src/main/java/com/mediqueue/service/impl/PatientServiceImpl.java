package com.mediqueue.service.impl;

import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.PatientService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class PatientServiceImpl implements PatientService {

    private final PatientRepository patientRepository;
    private final UserRepository userRepository;

    public PatientServiceImpl(PatientRepository patientRepository, UserRepository userRepository) {
        this.patientRepository = patientRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional
    public Patient createPatient(Patient patient, Long userId) {
        if (patient == null || userId == null) {
            throw new InvalidOperationException("Patient details and userId are required");
        }
        if (patient.getMadeasiHealthId() == null || patient.getMadeasiHealthId().isBlank()) {
            throw new InvalidOperationException("MADEASI Health ID is required");
        }
        if (patientRepository.existsByUserId(userId)) {
            throw new DuplicateResourceException("Patient", "userId", userId);
        }
        if (patientRepository.existsByMadeasiHealthId(patient.getMadeasiHealthId())) {
            throw new DuplicateResourceException(
                    "Patient", "madeasiHealthId", patient.getMadeasiHealthId());
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
        patient.setUser(user);
        return patientRepository.save(patient);
    }

    @Override
    public Patient getPatientById(Long id) {
        return patientRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", id));
    }

    @Override
    public Patient getPatientByHealthId(String madeasiHealthId) {
        return patientRepository.findByMadeasiHealthId(madeasiHealthId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Patient", "madeasiHealthId", madeasiHealthId));
    }

    @Override
    public Patient getPatientByUserId(Long userId) {
        return patientRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "userId", userId));
    }

    @Override
    public boolean existsByHealthId(String madeasiHealthId) {
        return patientRepository.existsByMadeasiHealthId(madeasiHealthId);
    }

    @Override
    public Page<Patient> searchPatientsByName(String fullName, Pageable pageable) {
        return patientRepository.findByFullNameContainingIgnoreCase(fullName, pageable);
    }

    @Override
    @Transactional
    public Patient updatePatientProfile(Long id, Patient updatedDetails) {
        if (updatedDetails == null) {
            throw new InvalidOperationException("Updated patient details are required");
        }
        Patient existing = getPatientById(id);
        if (updatedDetails.getFullName() != null && !updatedDetails.getFullName().isBlank()) {
            existing.setFullName(updatedDetails.getFullName());
        }
        if (updatedDetails.getBloodGroup() != null) {
            existing.setBloodGroup(updatedDetails.getBloodGroup());
        }
        if (updatedDetails.getEmergencyContactName() != null) {
            existing.setEmergencyContactName(updatedDetails.getEmergencyContactName());
        }
        if (updatedDetails.getEmergencyContactPhone() != null) {
            existing.setEmergencyContactPhone(updatedDetails.getEmergencyContactPhone());
        }
        if (updatedDetails.getAddress() != null) {
            existing.setAddress(updatedDetails.getAddress());
        }
        if (updatedDetails.getAllergiesSummary() != null) {
            existing.setAllergiesSummary(updatedDetails.getAllergiesSummary());
        }
        if (updatedDetails.getChronicConditions() != null) {
            existing.setChronicConditions(updatedDetails.getChronicConditions());
        }
        return patientRepository.save(existing);
    }
}

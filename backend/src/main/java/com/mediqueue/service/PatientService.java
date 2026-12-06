package com.mediqueue.service;

import com.mediqueue.entity.Patient;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface PatientService {

    Patient createPatient(Patient patient, Long userId);

    Patient getPatientById(Long id);

    Patient getPatientByHealthId(String madeasiHealthId);

    Patient getPatientByUserId(Long userId);

    boolean existsByHealthId(String madeasiHealthId);

    Page<Patient> searchPatientsByName(String fullName, Pageable pageable);

    Patient updatePatientProfile(Long id, Patient updatedDetails);
}

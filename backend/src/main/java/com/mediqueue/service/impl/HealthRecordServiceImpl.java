package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HealthRecordRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.HealthRecordService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class HealthRecordServiceImpl implements HealthRecordService {

    private final HealthRecordRepository healthRecordRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    private final AppointmentRepository appointmentRepository;

    public HealthRecordServiceImpl(
            HealthRecordRepository healthRecordRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            HospitalRepository hospitalRepository,
            AppointmentRepository appointmentRepository) {
        this.healthRecordRepository = healthRecordRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.hospitalRepository = hospitalRepository;
        this.appointmentRepository = appointmentRepository;
    }

    @Override
    @Transactional
    public HealthRecord createHealthRecord(
            HealthRecord record,
            Long patientId,
            Long doctorId,
            Long hospitalId,
            Long appointmentId) {
        if (record == null || patientId == null || doctorId == null || hospitalId == null) {
            throw new InvalidOperationException(
                    "HealthRecord details, patientId, doctorId, and hospitalId are required");
        }
        if (record.getRecordCode() == null || record.getRecordCode().isBlank()) {
            throw new InvalidOperationException("Record code is required");
        }
        if (record.getDiagnosis() == null || record.getDiagnosis().isBlank()) {
            throw new InvalidOperationException("Diagnosis is required");
        }
        if (healthRecordRepository.existsByRecordCode(record.getRecordCode())) {
            throw new DuplicateResourceException("HealthRecord", "recordCode", record.getRecordCode());
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", doctorId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));

        if (appointmentId != null) {
            if (healthRecordRepository.findByAppointmentId(appointmentId).isPresent()) {
                throw new DuplicateResourceException("HealthRecord", "appointmentId", appointmentId);
            }
            Appointment appointment = appointmentRepository.findById(appointmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", appointmentId));
            record.setAppointment(appointment);
        }

        record.setPatient(patient);
        record.setDoctor(doctor);
        record.setHospital(hospital);
        return healthRecordRepository.save(record);
    }

    @Override
    public HealthRecord getHealthRecordById(Long id) {
        return healthRecordRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("HealthRecord", "id", id));
    }

    @Override
    public HealthRecord getHealthRecordByCode(String recordCode) {
        return healthRecordRepository.findByRecordCode(recordCode)
                .orElseThrow(() -> new ResourceNotFoundException("HealthRecord", "recordCode", recordCode));
    }

    @Override
    public HealthRecord getHealthRecordByAppointmentId(Long appointmentId) {
        return healthRecordRepository.findByAppointmentId(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "HealthRecord", "appointmentId", appointmentId));
    }

    @Override
    public Page<HealthRecord> getPatientHealthHistory(Long patientId, Pageable pageable) {
        return healthRecordRepository.findByPatientIdOrderByVisitDateDesc(patientId, pageable);
    }

    @Override
    public Page<HealthRecord> getPatientHealthHistoryByHospital(
            Long patientId,
            Long hospitalId,
            Pageable pageable) {
        return healthRecordRepository.findByPatientIdAndHospitalIdOrderByVisitDateDesc(
                patientId, hospitalId, pageable);
    }

    @Override
    public Page<HealthRecord> getDoctorHealthRecords(Long doctorId, Pageable pageable) {
        return healthRecordRepository.findByDoctorIdOrderByVisitDateDesc(doctorId, pageable);
    }
}

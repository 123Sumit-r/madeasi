package com.mediqueue.service.impl;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AiTriageLogRepository;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.AiTriageService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AiTriageServiceImpl implements AiTriageService {

    private final AiTriageLogRepository aiTriageLogRepository;
    private final PatientRepository patientRepository;
    private final AppointmentRepository appointmentRepository;

    public AiTriageServiceImpl(
            AiTriageLogRepository aiTriageLogRepository,
            PatientRepository patientRepository,
            AppointmentRepository appointmentRepository) {
        this.aiTriageLogRepository = aiTriageLogRepository;
        this.patientRepository = patientRepository;
        this.appointmentRepository = appointmentRepository;
    }

    @Override
    @Transactional
    public AiTriageLog saveTriageLog(AiTriageLog triageLog, Long patientId, Long appointmentId) {
        if (triageLog == null || patientId == null) {
            throw new InvalidOperationException("Triage log details and patientId are required");
        }
        if (triageLog.getSymptomsInput() == null || triageLog.getSymptomsInput().isBlank()) {
            throw new InvalidOperationException("Symptoms input is required");
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        if (appointmentId != null) {
            Appointment appointment = appointmentRepository.findById(appointmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", appointmentId));
            triageLog.setAppointment(appointment);
        }

        triageLog.setPatient(patient);
        return aiTriageLogRepository.save(triageLog);
    }

    @Override
    public AiTriageLog getTriageLogById(Long id) {
        return aiTriageLogRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AiTriageLog", "id", id));
    }

    @Override
    public AiTriageLog getTriageLogByAppointmentId(Long appointmentId) {
        return aiTriageLogRepository.findByAppointmentId(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "AiTriageLog", "appointmentId", appointmentId));
    }

    @Override
    public Page<AiTriageLog> getPatientTriageLogs(Long patientId, Pageable pageable) {
        return aiTriageLogRepository.findByPatientIdOrderByCreatedAtDesc(patientId, pageable);
    }

    @Override
    public Page<AiTriageLog> getTriageLogsByUrgency(TriageUrgency urgency, Pageable pageable) {
        return aiTriageLogRepository.findByPredictedUrgencyOrderByCreatedAtDesc(urgency, pageable);
    }
}

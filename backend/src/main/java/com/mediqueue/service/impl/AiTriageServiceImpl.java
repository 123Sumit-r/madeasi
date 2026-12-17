package com.mediqueue.service.impl;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.dto.AiTriageAssessmentRequest;
import com.mediqueue.dto.AiTriageAssessmentResponse;
import com.mediqueue.dto.AiTriageResponse;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AiTriageLogRepository;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.AiTriageService;
import com.mediqueue.service.AiServiceClient;
import java.math.BigDecimal;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AiTriageServiceImpl implements AiTriageService {

    private final AiTriageLogRepository aiTriageLogRepository;
    private final PatientRepository patientRepository;
    private final AppointmentRepository appointmentRepository;
    private final AiServiceClient aiServiceClient;

    public AiTriageServiceImpl(
            AiTriageLogRepository aiTriageLogRepository,
            PatientRepository patientRepository,
            AppointmentRepository appointmentRepository) {
        this(aiTriageLogRepository, patientRepository, appointmentRepository, null);
    }

    @Autowired
    public AiTriageServiceImpl(
            AiTriageLogRepository aiTriageLogRepository,
            PatientRepository patientRepository,
            AppointmentRepository appointmentRepository,
            AiServiceClient aiServiceClient) {
        this.aiTriageLogRepository = aiTriageLogRepository;
        this.patientRepository = patientRepository;
        this.appointmentRepository = appointmentRepository;
        this.aiServiceClient = aiServiceClient;
    }

    @Override
    @Transactional
    public AiTriageAssessmentResponse assessAndSave(AiTriageAssessmentRequest request) {
        if (request == null) {
            throw new InvalidOperationException("Triage assessment request is required");
        }
        AiTriageLog triageLog = new AiTriageLog();
        triageLog.setSymptomsInput(request.symptoms());
        boolean serviceAvailable = true;
        boolean fallbackUsed = false;
        String guidance;
        String redFlagWarning;
        String disclaimer = AiTriageAssessmentResponse.DISCLAIMER;
        try {
            if (aiServiceClient == null) {
                throw new AiServiceClient.AiServiceUnavailableException("AI triage client is not configured");
            }
            AiServiceClient.AiServiceResult result = aiServiceClient.assess(request);
            if (result.predicted_urgency() == null || result.recommended_department() == null) {
                throw new AiServiceClient.AiServiceUnavailableException("AI service returned an invalid assessment");
            }
            triageLog.setPredictedUrgency(result.predicted_urgency());
            triageLog.setRecommendedDepartment(result.recommended_department());
            triageLog.setEstimatedWaitMins(result.estimated_wait_mins());
            triageLog.setConfidenceScore(result.confidence_score());
            triageLog.setModelVersion(result.model_version());
            guidance = result.guidance_summary();
            redFlagWarning = result.red_flag_warning();
            if (result.disclaimer() != null && !result.disclaimer().isBlank()) {
                disclaimer = result.disclaimer();
            }
        } catch (AiServiceClient.AiServiceUnavailableException ex) {
            // Do not log symptoms or patient data; the persisted entry marks that a fallback was used.
            serviceAvailable = false;
            fallbackUsed = true;
            triageLog.setPredictedUrgency(TriageUrgency.MODERATE);
            triageLog.setRecommendedDepartment("General Medicine");
            triageLog.setEstimatedWaitMins(null);
            triageLog.setConfidenceScore(BigDecimal.ZERO);
            triageLog.setModelVersion("fallback-ai-unavailable");
            guidance = "AI triage is currently unavailable. Please use the standard clinical assessment and inform staff if symptoms worsen.";
            redFlagWarning = "If there is severe pain, breathing difficulty, heavy bleeding, loss of consciousness, or other emergency symptoms, seek emergency care immediately.";
        }
        AiTriageLog saved = saveTriageLog(triageLog, request.patientId(), request.appointmentId());
        return new AiTriageAssessmentResponse(
                AiTriageResponse.from(saved), guidance, redFlagWarning, serviceAvailable, fallbackUsed, disclaimer);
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
            if (appointment.getPatient() == null || !patientId.equals(appointment.getPatient().getId())) {
                throw new InvalidOperationException("Appointment does not belong to this patient");
            }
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

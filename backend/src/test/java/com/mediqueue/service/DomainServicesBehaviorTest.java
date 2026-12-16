package com.mediqueue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Feedback;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.HospitalService;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.AuditAction;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.dto.AiTriageAssessmentRequest;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.AiTriageLogRepository;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.AuditLogRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.FeedbackRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.HospitalServiceRepository;
import com.mediqueue.repository.PatientConsentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.impl.AiTriageServiceImpl;
import com.mediqueue.service.impl.AppointmentServiceImpl;
import com.mediqueue.service.impl.AuditLogServiceImpl;
import com.mediqueue.service.impl.FeedbackServiceImpl;
import com.mediqueue.service.impl.HospitalServiceImpl;
import com.mediqueue.service.impl.HospitalServiceManagementServiceImpl;
import com.mediqueue.service.impl.PatientConsentServiceImpl;
import com.mediqueue.service.impl.PatientServiceImpl;
import com.mediqueue.service.impl.PaymentServiceImpl;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DomainServicesBehaviorTest {

    @Mock private PatientRepository patientRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private HospitalRepository hospitalRepository;
    @Mock private AppointmentRepository appointmentRepository;
    @Mock private UserRepository userRepository;
    @Mock private FeedbackRepository feedbackRepository;
    @Mock private PatientConsentRepository patientConsentRepository;
    @Mock private AiTriageLogRepository aiTriageLogRepository;
    @Mock private AuditLogRepository auditLogRepository;
    @Mock private HospitalServiceRepository hospitalServiceRepository;

    @Test
    void appointmentServiceAssignsSequentialTokenAndEmergencyPriority() {
        AppointmentServiceImpl service = new AppointmentServiceImpl(
                appointmentRepository, patientRepository, doctorRepository, hospitalRepository);

        Patient patient = new Patient();
        patient.setId(3L);
        Doctor doctor = new Doctor();
        doctor.setId(7L);
        Hospital hospital = new Hospital();
        hospital.setId(2L);
        doctor.setHospital(hospital);

        Appointment previous = new Appointment();
        previous.setTokenNumber(4);

        LocalDate tomorrow = LocalDate.now().plusDays(1);
        when(patientRepository.findById(3L)).thenReturn(Optional.of(patient));
        when(doctorRepository.findById(7L)).thenReturn(Optional.of(doctor));
        when(hospitalRepository.findById(2L)).thenReturn(Optional.of(hospital));
        when(appointmentRepository.findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                2L, 7L, tomorrow)).thenReturn(Optional.of(previous));
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));

        Appointment request = new Appointment();
        request.setAppointmentDate(tomorrow);
        request.setIsEmergencyPriority(true);

        Appointment saved = service.createAppointment(request, 3L, 7L, 2L);
        assertThat(saved.getTokenNumber()).isEqualTo(5);
        assertThat(saved.getPriorityLevel()).isEqualTo((short) 1);
    }

    @Test
    void patientAndHospitalServicesRejectDuplicatesAndInvalidCapacity() {
        PatientServiceImpl patientService = new PatientServiceImpl(patientRepository, userRepository);
        when(patientRepository.existsByUserId(10L)).thenReturn(true);

        Patient p = new Patient();
        p.setMadeasiHealthId("MID-1");
        assertThatThrownBy(() -> patientService.createPatient(p, 10L))
                .isInstanceOf(DuplicateResourceException.class);

        HospitalServiceImpl hospitalService = new HospitalServiceImpl(hospitalRepository, userRepository);
        assertThatThrownBy(() -> hospitalService.updateBedCapacity(2L, -1, 5, true))
                .isInstanceOf(InvalidOperationException.class);
    }

    @Test
    void paymentAndFeedbackServicesValidatePositiveAmountAndRatings() {
        PaymentServiceImpl paymentService = new PaymentServiceImpl(
                null, patientRepository, hospitalRepository, appointmentRepository);
        Payment invalidPayment = new Payment();
        invalidPayment.setPaymentReference("PAY-1");
        invalidPayment.setAmount(BigDecimal.ZERO);

        assertThatThrownBy(() -> paymentService.createPayment(invalidPayment, 1L, 2L, 3L))
                .isInstanceOf(InvalidOperationException.class);

        FeedbackServiceImpl feedbackService = new FeedbackServiceImpl(
                feedbackRepository, patientRepository, hospitalRepository, doctorRepository, appointmentRepository);
        Feedback invalidFeedback = new Feedback();
        invalidFeedback.setRating((short) 6);

        assertThatThrownBy(() -> feedbackService.submitFeedback(invalidFeedback, 1L, 2L, null, null))
                .isInstanceOf(InvalidOperationException.class);
    }

    @Test
    void consentTriageAuditAndHospitalServiceRulesWork() {
        PatientConsentServiceImpl consentService = new PatientConsentServiceImpl(
                patientConsentRepository, patientRepository, hospitalRepository, doctorRepository);

        PatientConsent active = new PatientConsent();
        active.setStatus(ConsentStatus.GRANTED);
        active.setExpiresAt(OffsetDateTime.now().plusDays(7));
        when(patientConsentRepository.findFirstByPatientIdAndHospitalIdAndConsentScopeAndStatusOrderByGrantedAtDesc(
                3L, 2L, ConsentScope.FULL_HISTORY, ConsentStatus.GRANTED))
                .thenReturn(Optional.of(active));

        assertThat(consentService.hasActiveConsentForScope(3L, 2L, ConsentScope.FULL_HISTORY)).isTrue();

        when(patientConsentRepository.findById(30L)).thenReturn(Optional.of(active));
        when(patientConsentRepository.save(any(PatientConsent.class))).thenAnswer(inv -> inv.getArgument(0));
        PatientConsent revoked = consentService.revokeConsent(30L);
        assertThat(revoked.getStatus()).isEqualTo(ConsentStatus.REVOKED);
        assertThat(revoked.getRevokedAt()).isNotNull();

        AiTriageServiceImpl triageService = new AiTriageServiceImpl(
                aiTriageLogRepository, patientRepository, appointmentRepository);
        Patient patient = new Patient();
        patient.setId(3L);
        when(patientRepository.findById(3L)).thenReturn(Optional.of(patient));
        when(aiTriageLogRepository.save(any(AiTriageLog.class))).thenAnswer(inv -> inv.getArgument(0));

        AiTriageLog log = new AiTriageLog();
        log.setSymptomsInput("Chest tightness");
        log.setPredictedUrgency(TriageUrgency.HIGH);
        log.setRecommendedDepartment("Cardiology");
        AiTriageLog savedLog = triageService.saveTriageLog(log, 3L, null);
        assertThat(savedLog.getPatient().getId()).isEqualTo(3L);

        AuditLogServiceImpl auditService = new AuditLogServiceImpl(
                auditLogRepository, userRepository, patientRepository);
        AuditLog audit = new AuditLog();
        audit.setTargetTable("patients");
        audit.setAction(AuditAction.VIEW);
        when(auditLogRepository.save(any(AuditLog.class))).thenAnswer(inv -> inv.getArgument(0));
        AuditLog savedAudit = auditService.recordAuditLog(audit, null, null);
        assertThat(savedAudit.getTargetTable()).isEqualTo("patients");

        HospitalServiceManagementServiceImpl hsm = new HospitalServiceManagementServiceImpl(
                hospitalServiceRepository, hospitalRepository);
        HospitalService hs = new HospitalService();
        hs.setServiceName("CT Scan");
        when(hospitalServiceRepository.existsByHospitalIdAndServiceNameIgnoreCase(2L, "CT Scan"))
                .thenReturn(true);
        assertThatThrownBy(() -> hsm.createHospitalService(hs, 2L))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void triageAssessmentUsesExplicitFallbackWhenAiServiceIsUnavailable() {
        AiTriageServiceImpl triageService = new AiTriageServiceImpl(
                aiTriageLogRepository, patientRepository, appointmentRepository);
        Patient patient = new Patient();
        patient.setId(3L);
        when(patientRepository.findById(3L)).thenReturn(Optional.of(patient));
        when(aiTriageLogRepository.save(any(AiTriageLog.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = triageService.assessAndSave(new AiTriageAssessmentRequest(
                3L, null, "Persistent cough and fever", "ADULT", 2, 3, 4, 10));

        assertThat(response.aiServiceAvailable()).isFalse();
        assertThat(response.fallbackUsed()).isTrue();
        assertThat(response.triage().modelVersion()).isEqualTo("fallback-ai-unavailable");
        assertThat(response.disclaimer()).contains("not a medical diagnosis");
    }
}

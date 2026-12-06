package com.mediqueue.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.AuditAction;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.entity.enums.UserRole;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.data.domain.PageRequest;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class GovernanceNotificationRepositoryIntegrationTest {

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PatientRepository patientRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private AiTriageLogRepository aiTriageLogRepository;

    @Autowired
    private PatientConsentRepository patientConsentRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Test
    void notificationAiTriageConsentAndAuditLogCrudAndQueries() {
        User user = new User();
        user.setEmail("gov.pat@madeasi.local");
        user.setPhone("+919222000001");
        user.setPasswordHash("hash");
        user.setRole(UserRole.PATIENT);
        userRepository.saveAndFlush(user);

        Patient patient = new Patient();
        patient.setUser(user);
        patient.setMadeasiHealthId("MID-TEST-GOV-01");
        patient.setFullName("Rohan Das");
        patient.setDateOfBirth(LocalDate.of(1992, 8, 10));
        patient.setGender(Gender.MALE);
        patientRepository.saveAndFlush(patient);

        Hospital hospital = new Hospital();
        hospital.setRegistrationNumber("REG-TEST-GOV-01");
        hospital.setName("CarePlus Institute");
        hospital.setHospitalType(HospitalType.MULTI_SPECIALTY);
        hospital.setPhone("+911133000001");
        hospital.setAddressLine("99 Wellness Blvd");
        hospital.setCity("Mumbai");
        hospital.setState("Maharashtra");
        hospital.setPincode("400001");
        hospitalRepository.saveAndFlush(hospital);

        // 1. NotificationRepository
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setChannel(NotificationChannel.WHATSAPP);
        notification.setNotificationType("TOKEN_ALERT");
        notification.setRecipientAddress("+919222000001");
        notification.setMessageBody("Your OPD token #12 is next.");
        notification.setStatus(NotificationStatus.SENT);
        Notification savedNotif = notificationRepository.saveAndFlush(notification);

        assertThat(notificationRepository.countByUserIdAndReadAtIsNull(user.getId())).isEqualTo(1L);
        assertThat(notificationRepository.findByUserIdAndChannelOrderByCreatedAtDesc(
                user.getId(), NotificationChannel.WHATSAPP, PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);

        savedNotif.setReadAt(OffsetDateTime.now());
        notificationRepository.saveAndFlush(savedNotif);
        assertThat(notificationRepository.countByUserIdAndReadAtIsNull(user.getId())).isZero();

        // 2. AiTriageLogRepository
        AiTriageLog triage = new AiTriageLog();
        triage.setPatient(patient);
        triage.setSymptomsInput("High fever and shortness of breath");
        triage.setPredictedUrgency(TriageUrgency.HIGH);
        triage.setRecommendedDepartment("Pulmonology");
        triage.setEstimatedWaitMins(15);
        triage.setConfidenceScore(new BigDecimal("0.9150"));
        triage.setModelVersion("triage-v1");
        AiTriageLog savedTriage = aiTriageLogRepository.saveAndFlush(triage);

        assertThat(aiTriageLogRepository.findByPatientIdOrderByCreatedAtDesc(
                patient.getId(), PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
        assertThat(aiTriageLogRepository.findByPredictedUrgencyOrderByCreatedAtDesc(
                TriageUrgency.HIGH, PageRequest.of(0, 10)).getContent())
                .extracting(AiTriageLog::getId).contains(savedTriage.getId());

        // 3. PatientConsentRepository
        PatientConsent consent = new PatientConsent();
        consent.setPatient(patient);
        consent.setHospital(hospital);
        consent.setConsentScope(ConsentScope.FULL_HISTORY);
        consent.setStatus(ConsentStatus.GRANTED);
        PatientConsent savedConsent = patientConsentRepository.saveAndFlush(consent);

        assertThat(patientConsentRepository.existsByPatientIdAndHospitalIdAndStatus(
                patient.getId(), hospital.getId(), ConsentStatus.GRANTED)).isTrue();
        assertThat(patientConsentRepository.findFirstByPatientIdAndHospitalIdAndConsentScopeAndStatusOrderByGrantedAtDesc(
                patient.getId(), hospital.getId(), ConsentScope.FULL_HISTORY, ConsentStatus.GRANTED)).isPresent();

        savedConsent.setStatus(ConsentStatus.REVOKED);
        savedConsent.setRevokedAt(OffsetDateTime.now());
        patientConsentRepository.saveAndFlush(savedConsent);
        entityManager.clear();
        assertThat(patientConsentRepository.existsByPatientIdAndHospitalIdAndStatus(
                patient.getId(), hospital.getId(), ConsentStatus.GRANTED)).isFalse();

        // 4. AuditLogRepository
        AuditLog audit = new AuditLog();
        audit.setActorUser(user);
        audit.setPatient(patient);
        audit.setTargetTable("health_records");
        audit.setTargetRecordId(101L);
        audit.setAction(AuditAction.VIEW);
        audit.setIpAddress("127.0.0.1");
        audit.setDetailsJson(Map.of("reason", "OPD consultation access"));
        AuditLog savedAudit = auditLogRepository.saveAndFlush(audit);

        assertThat(auditLogRepository.findByPatientIdOrderByCreatedAtDesc(
                patient.getId(), PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
        assertThat(auditLogRepository.findByActorUserIdOrderByCreatedAtDesc(
                user.getId(), PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
        assertThat(auditLogRepository.findByTargetTableAndTargetRecordIdOrderByCreatedAtDesc(
                "health_records", 101L, PageRequest.of(0, 10)).getContent())
                .extracting(AuditLog::getId).contains(savedAudit.getId());

        auditLogRepository.delete(savedAudit);
        patientConsentRepository.delete(savedConsent);
        aiTriageLogRepository.delete(savedTriage);
        notificationRepository.delete(savedNotif);
        auditLogRepository.flush();
        assertThat(auditLogRepository.findById(savedAudit.getId())).isEmpty();
    }
}

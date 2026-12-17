package com.mediqueue.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.repository.AiTriageLogRepository;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DiagnosticReportRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.FeedbackRepository;
import com.mediqueue.repository.HealthRecordRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.HospitalServiceRepository;
import com.mediqueue.repository.NotificationRepository;
import com.mediqueue.repository.PatientConsentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.PaymentRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.entity.enums.ConsentScope;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

@ExtendWith(MockitoExtension.class)
class AccessControlServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private HospitalRepository hospitalRepository;
    @Mock private AppointmentRepository appointmentRepository;
    @Mock private HealthRecordRepository healthRecordRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private DiagnosticReportRepository diagnosticReportRepository;
    @Mock private FeedbackRepository feedbackRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private HospitalServiceRepository hospitalServiceRepository;
    @Mock private AiTriageLogRepository aiTriageLogRepository;
    @Mock private PatientConsentRepository patientConsentRepository;

    private AccessControlService accessControl;

    @BeforeEach
    void setUp() {
        accessControl = new AccessControlService(
                userRepository, patientRepository, doctorRepository, hospitalRepository,
                appointmentRepository, healthRecordRepository, paymentRepository,
                diagnosticReportRepository, feedbackRepository, notificationRepository,
                hospitalServiceRepository, aiTriageLogRepository, patientConsentRepository
        );
    }

    private Authentication auth(String email, String role) {
        return new UsernamePasswordAuthenticationToken(
                email, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    @Test
    void patientOwnershipPreventsCrossPatientAccess() {
        User patientUser = new User();
        patientUser.setId(10L);
        patientUser.setEmail("alice@madeasi.org");

        Patient alice = new Patient();
        alice.setId(100L);
        alice.setUser(patientUser);

        User otherUser = new User();
        otherUser.setId(20L);
        otherUser.setEmail("bob@madeasi.org");

        Patient bob = new Patient();
        bob.setId(200L);
        bob.setUser(otherUser);

        when(patientRepository.findById(100L)).thenReturn(Optional.of(alice));
        when(patientRepository.findById(200L)).thenReturn(Optional.of(bob));
        when(userRepository.findByEmailIgnoreCase("alice@madeasi.org"))
                .thenReturn(Optional.of(patientUser));

        Authentication aliceAuth = auth("alice@madeasi.org", "PATIENT");
        assertThat(accessControl.isPatientOwner(aliceAuth, 100L)).isTrue();
        assertThat(accessControl.isPatientOwner(aliceAuth, 200L)).isFalse();
        assertThat(accessControl.canAccessPatient(aliceAuth, 200L)).isFalse();
    }

    @Test
    void hospitalAdminRestrictedToOwnHospitalOnly() {
        User adminA = new User();
        adminA.setId(30L);
        adminA.setEmail("admin.city@madeasi.org");

        Hospital hospital1 = new Hospital();
        hospital1.setId(1L);
        hospital1.setAdminUser(adminA);

        User adminB = new User();
        adminB.setId(31L);
        adminB.setEmail("admin.metro@madeasi.org");

        Hospital hospital2 = new Hospital();
        hospital2.setId(2L);
        hospital2.setAdminUser(adminB);

        when(hospitalRepository.findById(1L)).thenReturn(Optional.of(hospital1));
        when(hospitalRepository.findById(2L)).thenReturn(Optional.of(hospital2));

        Authentication adminAAuth = auth("admin.city@madeasi.org", "HOSPITAL_ADMIN");
        assertThat(accessControl.isHospitalAdmin(adminAAuth, 1L)).isTrue();
        assertThat(accessControl.isHospitalAdmin(adminAAuth, 2L)).isFalse();
        assertThat(accessControl.isHospitalAdmin(auth("root@madeasi.org", "SYSTEM_ADMIN"), 2L)).isTrue();
        assertThat(accessControl.canReadDoctorQueue(adminAAuth, 7L, 1L)).isTrue();
        assertThat(accessControl.canReadDoctorQueue(adminAAuth, 7L, 2L)).isFalse();
        assertThat(accessControl.isDoctorInHospital(adminAAuth, 7L, 1L)).isFalse();

        Authentication doctor = auth("doctor@example.test", "DOCTOR");
        when(doctorRepository.existsByIdAndHospitalIdAndUserEmailIgnoreCase(7L, 1L, doctor.getName()))
                .thenReturn(true);
        assertThat(accessControl.canReadDoctorQueue(doctor, 7L, 1L)).isTrue();
        assertThat(accessControl.canReadDoctorQueue(doctor, 8L, 1L)).isFalse();
        assertThat(accessControl.canReadDoctorQueue(doctor, 7L, 2L)).isFalse();
        assertThat(accessControl.canReadDoctorQueue(auth(doctor.getName(), "PATIENT"), 7L, 1L)).isFalse();
    }

    @Test
    void doctorRequiresConsentForCrossHospitalPatientAccessAndOwnsAppointments() {
        User docUser = new User();
        docUser.setId(40L);
        docUser.setEmail("dr.sharma@madeasi.org");

        Hospital hospital = new Hospital();
        hospital.setId(5L);

        Doctor doctor = new Doctor();
        doctor.setId(50L);
        doctor.setUser(docUser);
        doctor.setHospital(hospital);

        Patient patient = new Patient();
        patient.setId(300L);
        User pUser = new User();
        pUser.setEmail("patient@madeasi.org");
        patient.setUser(pUser);

        when(patientRepository.findById(300L)).thenReturn(Optional.of(patient));
        when(userRepository.findByEmailIgnoreCase("dr.sharma@madeasi.org"))
                .thenReturn(Optional.of(docUser));
        when(doctorRepository.findByUserId(40L)).thenReturn(Optional.of(doctor));
        when(patientConsentRepository.findByPatientIdAndHospitalIdAndStatus(
                300L, 5L, ConsentStatus.GRANTED)).thenReturn(List.of());

        Authentication docAuth = auth("dr.sharma@madeasi.org", "DOCTOR");
        assertThat(accessControl.canAccessPatient(docAuth, 300L)).isFalse();

        PatientConsent grant = new PatientConsent();
        grant.setConsentScope(ConsentScope.RECORDS_ONLY);
        when(patientConsentRepository.findByPatientIdAndHospitalIdAndStatus(
                300L, 5L, ConsentStatus.GRANTED)).thenReturn(List.of(grant));
        assertThat(accessControl.canReadHistory(docAuth, 300L, "RECORDS_ONLY")).isTrue();
        assertThat(accessControl.canReadHistory(docAuth, 300L, "DIAGNOSTICS_ONLY")).isFalse();
        grant.setConsentScope(ConsentScope.FULL_HISTORY);
        grant.setExpiresAt(OffsetDateTime.now().minusSeconds(1));
        assertThat(accessControl.canAccessPatient(docAuth, 300L)).isFalse();
        grant.setExpiresAt(null);
        grant.setDoctor(new Doctor());
        assertThat(accessControl.canAccessPatient(docAuth, 300L)).isFalse();
        grant.setDoctor(doctor);
        assertThat(accessControl.canAccessPatient(docAuth, 300L)).isTrue();

        Appointment appt = new Appointment();
        appt.setId(77L);
        appt.setDoctor(doctor);
        appt.setHospital(hospital);
        appt.setPatient(patient);
        when(doctorRepository.findById(50L)).thenReturn(Optional.of(doctor));
        when(appointmentRepository.findById(77L)).thenReturn(Optional.of(appt));
        assertThat(accessControl.canUpdateAppointmentStatus(docAuth, 77L)).isTrue();
    }

    @Test
    void paymentHealthRecordAndConsentRespectOwnership() {
        User pUser = new User();
        pUser.setEmail("owner@madeasi.org");
        Patient owner = new Patient();
        owner.setId(12L);
        owner.setUser(pUser);

        Hospital hospital = new Hospital();
        hospital.setId(8L);
        User hAdmin = new User();
        hAdmin.setEmail("hosp@madeasi.org");
        hospital.setAdminUser(hAdmin);

        Payment pay = new Payment();
        pay.setId(91L);
        pay.setPatient(owner);
        pay.setHospital(hospital);

        HealthRecord rec = new HealthRecord();
        rec.setId(92L);
        rec.setPatient(owner);
        rec.setHospital(hospital);

        PatientConsent consent = new PatientConsent();
        consent.setId(93L);
        consent.setPatient(owner);
        consent.setHospital(hospital);

        when(patientRepository.findById(12L)).thenReturn(Optional.of(owner));
        when(hospitalRepository.findById(8L)).thenReturn(Optional.of(hospital));
        when(paymentRepository.findById(91L)).thenReturn(Optional.of(pay));
        when(healthRecordRepository.findById(92L)).thenReturn(Optional.of(rec));
        when(patientConsentRepository.findById(93L)).thenReturn(Optional.of(consent));

        Authentication ownerAuth = auth("owner@madeasi.org", "PATIENT");
        Authentication intruderAuth = auth("intruder@madeasi.org", "PATIENT");
        Authentication hospitalAdminAuth = auth("hosp@madeasi.org", "HOSPITAL_ADMIN");

        assertThat(accessControl.canAccessPayment(ownerAuth, 91L)).isTrue();
        assertThat(accessControl.canAccessPayment(hospitalAdminAuth, 91L)).isTrue();
        assertThat(accessControl.canAccessPayment(intruderAuth, 91L)).isFalse();

        assertThat(accessControl.canAccessHealthRecord(ownerAuth, 92L)).isTrue();
        assertThat(accessControl.canAccessHealthRecord(intruderAuth, 92L)).isFalse();

        assertThat(accessControl.isConsentPatientOwner(ownerAuth, 93L)).isTrue();
        assertThat(accessControl.isConsentPatientOwner(hospitalAdminAuth, 93L)).isFalse();
        assertThat(accessControl.canAccessConsent(hospitalAdminAuth, 93L)).isTrue();
    }
}

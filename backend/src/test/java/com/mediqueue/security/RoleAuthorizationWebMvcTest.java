package com.mediqueue.security;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.controller.AppointmentController;
import com.mediqueue.controller.AuditLogController;
import com.mediqueue.controller.HospitalController;
import com.mediqueue.controller.PatientConsentController;
import com.mediqueue.controller.PatientController;
import com.mediqueue.controller.PaymentController;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.entity.enums.PaymentCategory;
import com.mediqueue.entity.enums.PaymentMethod;
import com.mediqueue.entity.enums.PaymentStatus;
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
import com.mediqueue.service.AppointmentService;
import com.mediqueue.service.AuditLogService;
import com.mediqueue.service.HospitalService;
import com.mediqueue.service.PatientConsentService;
import com.mediqueue.service.PatientService;
import com.mediqueue.service.PaymentService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = {
        PatientController.class,
        HospitalController.class,
        AppointmentController.class,
        PaymentController.class,
        PatientConsentController.class,
        AuditLogController.class
})
@Import({SecurityConfig.class, AccessControlService.class})
class RoleAuthorizationWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean private PatientService patientService;
    @MockitoBean private HospitalService hospitalService;
    @MockitoBean private AppointmentService appointmentService;
    @MockitoBean private PaymentService paymentService;
    @MockitoBean private PatientConsentService patientConsentService;
    @MockitoBean private AuditLogService auditLogService;

    @MockitoBean private UserRepository userRepository;
    @MockitoBean private PatientRepository patientRepository;
    @MockitoBean private DoctorRepository doctorRepository;
    @MockitoBean private HospitalRepository hospitalRepository;
    @MockitoBean private AppointmentRepository appointmentRepository;
    @MockitoBean private HealthRecordRepository healthRecordRepository;
    @MockitoBean private PaymentRepository paymentRepository;
    @MockitoBean private DiagnosticReportRepository diagnosticReportRepository;
    @MockitoBean private FeedbackRepository feedbackRepository;
    @MockitoBean private NotificationRepository notificationRepository;
    @MockitoBean private HospitalServiceRepository hospitalServiceRepository;
    @MockitoBean private AiTriageLogRepository aiTriageLogRepository;
    @MockitoBean private PatientConsentRepository patientConsentRepository;

    @Test
    void unauthenticatedRequestsAlwaysReturn401() throws Exception {
        mockMvc.perform(get("/api/v1/patients/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        mockMvc.perform(get("/api/v1/audit-logs/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    @WithMockUser(username = "alice@madeasi.org", roles = "PATIENT")
    void patientCanAccessOwnRecordButManipulatedIdReturns403() throws Exception {
        User aliceUser = new User();
        aliceUser.setId(1L);
        aliceUser.setEmail("alice@madeasi.org");

        Patient alice = new Patient();
        alice.setId(10L);
        alice.setUser(aliceUser);
        alice.setMadeasiHealthId("MID-ALICE-01");
        alice.setFullName("Alice");
        alice.setDateOfBirth(LocalDate.of(1995, 1, 1));
        alice.setGender(Gender.FEMALE);

        User bobUser = new User();
        bobUser.setId(2L);
        bobUser.setEmail("bob@madeasi.org");

        Patient bob = new Patient();
        bob.setId(20L);
        bob.setUser(bobUser);

        when(patientRepository.findById(10L)).thenReturn(Optional.of(alice));
        when(patientRepository.findById(20L)).thenReturn(Optional.of(bob));
        when(userRepository.findByEmailIgnoreCase("alice@madeasi.org")).thenReturn(Optional.of(aliceUser));
        when(patientService.getPatientById(10L)).thenReturn(alice);

        mockMvc.perform(get("/api/v1/patients/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.madeasiHealthId").value("MID-ALICE-01"));

        // Manipulated patient ID -> 403 Forbidden
        mockMvc.perform(get("/api/v1/patients/20"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        // Patient trying to read another patient's payment -> 403 Forbidden
        Payment bobPayment = new Payment();
        bobPayment.setId(55L);
        bobPayment.setPatient(bob);
        Hospital hosp = new Hospital();
        hosp.setId(3L);
        bobPayment.setHospital(hosp);
        bobPayment.setPaymentReference("PAY-BOB");
        bobPayment.setPaymentCategory(PaymentCategory.OPD_CONSULTATION);
        bobPayment.setAmount(new BigDecimal("500.00"));
        bobPayment.setStatus(PaymentStatus.SUCCESS);
        bobPayment.setPaymentMethod(PaymentMethod.UPI);
        when(paymentRepository.findById(55L)).thenReturn(Optional.of(bobPayment));

        mockMvc.perform(get("/api/v1/payments/55"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        // Patient trying to access audit logs -> 403 Forbidden
        mockMvc.perform(get("/api/v1/audit-logs/patient/10"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        // Patient trying to cancel or reschedule another patient's appointment -> 403 Forbidden
        Appointment bobAppointment = new Appointment();
        bobAppointment.setId(88L);
        bobAppointment.setPatient(bob);
        when(appointmentRepository.findById(88L)).thenReturn(Optional.of(bobAppointment));

        mockMvc.perform(patch("/api/v1/appointments/88/cancel"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(patch("/api/v1/appointments/88/reschedule")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"appointmentDate\":\"2027-01-10\",\"slotTime\":\"11:00:00\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    @Test
    @WithMockUser(username = "admin1@madeasi.org", roles = "HOSPITAL_ADMIN")
    void hospitalAdminRestrictedToOwnHospitalForBedsPaymentsAndConsents() throws Exception {
        User admin1 = new User();
        admin1.setId(5L);
        admin1.setEmail("admin1@madeasi.org");

        Hospital ownHospital = new Hospital();
        ownHospital.setId(1L);
        ownHospital.setAdminUser(admin1);
        ownHospital.setRegistrationNumber("REG-1");
        ownHospital.setName("Hospital One");
        ownHospital.setHospitalType(HospitalType.PRIVATE);
        ownHospital.setAvailableIcuBeds(15);

        User admin2 = new User();
        admin2.setId(6L);
        admin2.setEmail("admin2@madeasi.org");

        Hospital otherHospital = new Hospital();
        otherHospital.setId(2L);
        otherHospital.setAdminUser(admin2);

        when(hospitalRepository.findById(1L)).thenReturn(Optional.of(ownHospital));
        when(hospitalRepository.findById(2L)).thenReturn(Optional.of(otherHospital));
        when(hospitalService.updateBedCapacity(1L, 100, 15, true)).thenReturn(ownHospital);
        when(patientConsentService.getHospitalConsentsByStatus(1L, ConsentStatus.GRANTED, PageRequest.of(0, 20)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));

        mockMvc.perform(patch("/api/v1/hospitals/1/beds")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"totalBeds\":100,\"availableIcuBeds\":15,\"emergencyAvailable\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1));

        // Manipulated hospitalId -> 403 Forbidden
        mockMvc.perform(patch("/api/v1/hospitals/2/beds")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"totalBeds\":100,\"availableIcuBeds\":15,\"emergencyAvailable\":true}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(get("/api/v1/payments/hospital/2"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(get("/api/v1/patient-consents/hospital/1").param("status", "GRANTED"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/patient-consents/hospital/2").param("status", "GRANTED"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }
}

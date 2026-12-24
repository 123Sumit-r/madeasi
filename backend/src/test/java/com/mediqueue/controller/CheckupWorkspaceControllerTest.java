package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.account.EmailVerification;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.Consultations;
import com.mediqueue.service.HospitalApplications;
import com.mediqueue.service.Reception;
import java.time.OffsetDateTime;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = {ConsultationController.class, ReceptionController.class},
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.REGEX,
                pattern = "com\\.mediqueue\\.account\\.RegistrationThrottle"))
@Import({SecurityConfig.class, AccessControlService.class})
@ActiveProfiles({"local", "accounts"})
class CheckupWorkspaceControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean private Consultations consultations;
    @MockitoBean private Reception reception;
    @MockitoBean private EmailVerification emailVerification;
    @MockitoBean private HospitalApplications hospitalApplications;

    @MockitoBean private com.mediqueue.repository.UserRepository userRepository;
    @MockitoBean private com.mediqueue.repository.PatientRepository patientRepository;
    @MockitoBean private com.mediqueue.repository.DoctorRepository doctorRepository;
    @MockitoBean private com.mediqueue.repository.HospitalRepository hospitalRepository;
    @MockitoBean private com.mediqueue.repository.AppointmentRepository appointmentRepository;
    @MockitoBean private com.mediqueue.repository.HealthRecordRepository healthRecordRepository;
    @MockitoBean private com.mediqueue.repository.PaymentRepository paymentRepository;
    @MockitoBean private com.mediqueue.repository.DiagnosticReportRepository diagnosticReportRepository;
    @MockitoBean private com.mediqueue.repository.FeedbackRepository feedbackRepository;
    @MockitoBean private com.mediqueue.repository.NotificationRepository notificationRepository;
    @MockitoBean private com.mediqueue.repository.HospitalServiceRepository hospitalServiceRepository;
    @MockitoBean private com.mediqueue.repository.AiTriageLogRepository aiTriageLogRepository;
    @MockitoBean private com.mediqueue.repository.PatientConsentRepository patientConsentRepository;

    @Test
    @WithMockUser(username = "doctor@madeasi.test", roles = "DOCTOR")
    void doctorFetchesCurrentAssignedPatientAndCannotCallReceptionEndpoints() throws Exception {
        when(emailVerification.doctorAccess(eq("doctor@madeasi.test"), anyString()))
                .thenReturn(true);
        when(consultations.current("doctor@madeasi.test"))
                .thenReturn(Map.of("active", true, "appointmentId", 42L, "status", "CALLED"));

        mockMvc.perform(get("/api/v1/consultations/current"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.appointmentId").value(42))
                .andExpect(jsonPath("$.status").value("CALLED"));

        mockMvc.perform(post("/api/v1/reception/doctors/5/next"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/reception/doctors/5/queue-paused").param("paused", "true"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "desk@madeasi.test", roles = "RECEPTIONIST")
    void receptionistControlsQueuePauseAndCannotAccessClinicalWorkspace() throws Exception {
        when(reception.setQueuePaused("desk@madeasi.test", 5L, true)).thenReturn(true);

        mockMvc.perform(post("/api/v1/reception/doctors/5/queue-paused").param("paused", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paused").value(true));
        verify(reception).setQueuePaused("desk@madeasi.test", 5L, true);

        mockMvc.perform(get("/api/v1/consultations/current"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "patient@madeasi.test", roles = "PATIENT")
    void patientCannotReadDoctorCurrentRoomOrToggleReceptionQueue() throws Exception {
        when(emailVerification.status("patient@madeasi.test"))
                .thenReturn(new EmailVerification.Status(true, OffsetDateTime.now(), false));

        mockMvc.perform(get("/api/v1/consultations/current"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/reception/doctors/5/queue-paused").param("paused", "true"))
                .andExpect(status().isForbidden());
    }
}

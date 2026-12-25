package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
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
import com.mediqueue.service.FamilyMemberService;
import com.mediqueue.service.FollowUpService;
import com.mediqueue.service.HospitalApplications;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = {FollowUpController.class, FamilyMemberController.class},
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.REGEX,
                pattern = "com\\.mediqueue\\.account\\.RegistrationThrottle"))
@Import({SecurityConfig.class, AccessControlService.class})
@ActiveProfiles({"local", "accounts"})
class FollowUpControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean private FollowUpService followUpService;
    @MockitoBean private FamilyMemberService familyMemberService;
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
    @WithMockUser(username = "patient@madeasi.test", roles = "PATIENT")
    void patientCanListPrepareAndCancelFollowUpsAndFetchAuthorizedFamilyHealthRecords() throws Exception {
        when(emailVerification.status("patient@madeasi.test"))
                .thenReturn(new EmailVerification.Status(true, OffsetDateTime.now(), false));

        when(followUpService.listMine("patient@madeasi.test"))
                .thenReturn(List.of(Map.of(
                        "id", 11L,
                        "status", "RECOMMENDED",
                        "doctor_name", "Synthetic Doctor",
                        "reason", "Review BP readings")));
        when(followUpService.prepareBooking("patient@madeasi.test", 11L))
                .thenReturn(Map.of("id", 11L, "doctor_id", 5L, "hospital_id", 2L));
        when(familyMemberService.authorizedHealthRecords("patient@madeasi.test", 99L))
                .thenThrow(new AccessDeniedException("Restricted family health records"));

        mockMvc.perform(get("/api/v1/follow-ups/mine"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(11))
                .andExpect(jsonPath("$[0].status").value("RECOMMENDED"));

        mockMvc.perform(get("/api/v1/follow-ups/11/booking-context"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.doctor_id").value(5));

        mockMvc.perform(post("/api/v1/follow-ups/11/cancel")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Recovered\"}"))
                .andExpect(status().isNoContent());
        verify(followUpService).cancelFollowUp(eq("patient@madeasi.test"), eq(11L), eq("Recovered"));

        mockMvc.perform(get("/api/v1/family-members/99/health-records"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "desk@madeasi.test", roles = "RECEPTIONIST")
    void receptionistCannotAccessPatientFollowUpEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/follow-ups/mine"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/follow-ups/11/cancel"))
                .andExpect(status().isForbidden());
    }
}

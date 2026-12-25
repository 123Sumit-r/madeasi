package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.account.EmailVerification;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.FamilyMemberService;
import com.mediqueue.service.FamilyMemberService.FamilyMemberSummary;
import com.mediqueue.service.HospitalApplications;
import java.time.LocalDate;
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
        controllers = {FamilyMemberController.class},
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.REGEX,
                pattern = "com\\.mediqueue\\.account\\.RegistrationThrottle"))
@Import({SecurityConfig.class, AccessControlService.class})
@ActiveProfiles({"local", "accounts"})
class FamilyMemberControllerTest {

    @Autowired
    private MockMvc mockMvc;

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
    void verifiedPatientManagesFamilyMembersAndBlocksUnauthorizedHistory() throws Exception {
        when(emailVerification.status("patient@madeasi.test"))
                .thenReturn(new EmailVerification.Status(true, OffsetDateTime.now(), false));

        var mother = new FamilyMemberSummary(
                10L, 55L, "Synthetic Mother", LocalDate.of(1965, 3, 10), 61, Gender.FEMALE,
                "MQ-MOTHER01", "Mother", "9876543210", "NEW_DEPENDENT", "GRANTED",
                false, false, false, false, false, 1L, OffsetDateTime.now());

        when(familyMemberService.listMyFamily("patient@madeasi.test"))
                .thenReturn(Map.of("members", List.of(mother), "incomingRequests", List.of()));
        when(familyMemberService.addNewDependent(eq("patient@madeasi.test"), any()))
                .thenReturn(mother);
        when(familyMemberService.authorizedMedicalHistory("patient@madeasi.test", 10L))
                .thenThrow(new AccessDeniedException("Family medical records require explicit patient consent"));

        mockMvc.perform(get("/api/v1/family-members"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[0].relationship").value("Mother"))
                .andExpect(jsonPath("$.members[0].identityVerified").value(false));

        mockMvc.perform(post("/api/v1/family-members/new")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Synthetic Mother",
                                  "dateOfBirth": "1965-03-10",
                                  "gender": "FEMALE",
                                  "relationship": "Mother",
                                  "contactPhone": "9876543210"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.healthId").value("MQ-MOTHER01"));

        mockMvc.perform(get("/api/v1/family-members/10/medical-history"))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/v1/family-members/10"))
                .andExpect(status().isNoContent());
        verify(familyMemberService).unlinkFamilyMember("patient@madeasi.test", 10L);
    }

    @Test
    @WithMockUser(username = "doctor@madeasi.test", roles = "DOCTOR")
    void clinicalAndOperationalRolesCannotAccessPatientFamilyEndpoints() throws Exception {
        when(emailVerification.doctorAccess(eq("doctor@madeasi.test"), anyString())).thenReturn(true);

        mockMvc.perform(get("/api/v1/family-members"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/family-members/10/respond").param("approve", "true"))
                .andExpect(status().isForbidden());
    }
}

package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.enums.ConsentScope;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.PatientConsentService;
import java.time.OffsetDateTime;
import java.util.List;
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

@WebMvcTest(PatientConsentController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class PatientConsentControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private PatientConsentService patientConsentService;

    private PatientConsent sampleConsent(Long id, ConsentStatus status) {
        Patient patient = new Patient();
        patient.setId(3L);

        Hospital hospital = new Hospital();
        hospital.setId(2L);

        Doctor doctor = new Doctor();
        doctor.setId(7L);

        PatientConsent consent = new PatientConsent();
        consent.setId(id);
        consent.setPatient(patient);
        consent.setHospital(hospital);
        consent.setDoctor(doctor);
        consent.setConsentScope(ConsentScope.FULL_HISTORY);
        consent.setStatus(status);
        consent.setGrantedAt(OffsetDateTime.now());
        if (status == ConsentStatus.REVOKED) {
            consent.setRevokedAt(OffsetDateTime.now());
        }
        return consent;
    }

    @Test
    void grantConsentReturnsCreatedDto() throws Exception {
        when(patientConsentService.grantConsent(
                any(PatientConsent.class), eq(3L), eq(2L), eq(7L)))
                .thenReturn(sampleConsent(30L, ConsentStatus.GRANTED));

        String payload = """
                {
                  "patientId": 3,
                  "hospitalId": 2,
                  "doctorId": 7,
                  "consentScope": "FULL_HISTORY"
                }
                """;

        mockMvc.perform(post("/api/v1/patient-consents")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(30))
                .andExpect(jsonPath("$.consentScope").value("FULL_HISTORY"))
                .andExpect(jsonPath("$.status").value("GRANTED"));
    }

    @Test
    void grantConsentInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": null,
                  "hospitalId": null,
                  "consentScope": null
                }
                """;

        mockMvc.perform(post("/api/v1/patient-consents")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.patientId").exists())
                .andExpect(jsonPath("$.validationErrors.hospitalId").exists())
                .andExpect(jsonPath("$.validationErrors.consentScope").exists());
    }

    @Test
    void checkActiveConsentListAndRevokeReturnOk() throws Exception {
        PatientConsent granted = sampleConsent(30L, ConsentStatus.GRANTED);
        PatientConsent revoked = sampleConsent(30L, ConsentStatus.REVOKED);

        when(patientConsentService.getActiveConsentsForHospital(3L, 2L))
                .thenReturn(List.of(granted));
        when(patientConsentService.getHospitalConsentsByStatus(
                eq(2L), eq(ConsentStatus.GRANTED), any()))
                .thenReturn(new PageImpl<>(List.of(granted), PageRequest.of(0, 20), 1));
        when(patientConsentService.hasActiveConsentForScope(3L, 2L, ConsentScope.FULL_HISTORY))
                .thenReturn(true);
        when(patientConsentService.revokeConsent(30L)).thenReturn(revoked);

        mockMvc.perform(get("/api/v1/patient-consents/patient/3/hospital/2/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(30));

        mockMvc.perform(get("/api/v1/patient-consents/hospital/2").param("status", "GRANTED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/patient-consents/check")
                        .param("patientId", "3")
                        .param("hospitalId", "2")
                        .param("scope", "FULL_HISTORY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasActiveConsent").value(true));

        mockMvc.perform(patch("/api/v1/patient-consents/30/revoke"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVOKED"))
                .andExpect(jsonPath("$.revokedAt").exists());
    }

    @Test
    void getMissingConsentReturnsNotFound() throws Exception {
        when(patientConsentService.getConsentById(999L))
                .thenThrow(new ResourceNotFoundException("PatientConsent", "id", 999L));

        mockMvc.perform(get("/api/v1/patient-consents/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

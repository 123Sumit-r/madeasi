package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.dto.AiTriageAssessmentRequest;
import com.mediqueue.dto.AiTriageAssessmentResponse;
import com.mediqueue.dto.AiTriageResponse;
import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.AiTriageService;
import java.math.BigDecimal;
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

@WebMvcTest(AiTriageController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class AiTriageControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private AiTriageService aiTriageService;

    private AiTriageLog sampleTriage(Long id) {
        Patient patient = new Patient();
        patient.setId(3L);

        Appointment appointment = new Appointment();
        appointment.setId(100L);

        AiTriageLog log = new AiTriageLog();
        log.setId(id);
        log.setPatient(patient);
        log.setAppointment(appointment);
        log.setSymptomsInput("Mild fever and dry cough for 2 days");
        log.setPredictedUrgency(TriageUrgency.MODERATE);
        log.setRecommendedDepartment("General Medicine");
        log.setEstimatedWaitMins(25);
        log.setConfidenceScore(new BigDecimal("0.8750"));
        log.setModelVersion("triage-v1");
        return log;
    }

    @Test
    void saveTriageLogReturnsCreatedWithGuidanceDisclaimer() throws Exception {
        when(aiTriageService.saveTriageLog(any(AiTriageLog.class), eq(3L), eq(100L)))
                .thenReturn(sampleTriage(60L));

        String payload = """
                {
                  "patientId": 3,
                  "appointmentId": 100,
                  "symptomsInput": "Mild fever and dry cough for 2 days",
                  "predictedUrgency": "MODERATE",
                  "recommendedDepartment": "General Medicine",
                  "estimatedWaitMins": 25,
                  "confidenceScore": 0.8750,
                  "modelVersion": "triage-v1"
                }
                """;

        mockMvc.perform(post("/api/v1/ai-triage")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(60))
                .andExpect(jsonPath("$.predictedUrgency").value("MODERATE"))
                .andExpect(jsonPath("$.recommendedDepartment").value("General Medicine"))
                .andExpect(jsonPath("$.guidanceDisclaimer")
                        .value(AiTriageResponse.PRELIMINARY_GUIDANCE_DISCLAIMER));
    }

    @Test
    void saveTriageLogInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": null,
                  "symptomsInput": "",
                  "predictedUrgency": null,
                  "recommendedDepartment": "",
                  "confidenceScore": 1.5000
                }
                """;

        mockMvc.perform(post("/api/v1/ai-triage")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.patientId").exists())
                .andExpect(jsonPath("$.validationErrors.symptomsInput").exists())
                .andExpect(jsonPath("$.validationErrors.predictedUrgency").exists())
                .andExpect(jsonPath("$.validationErrors.recommendedDepartment").exists())
                .andExpect(jsonPath("$.validationErrors.confidenceScore").exists());
    }

    @Test
    void getTriageEndpointsReturnOkAndNotFound() throws Exception {
        AiTriageLog log = sampleTriage(60L);
        when(aiTriageService.getTriageLogByAppointmentId(100L)).thenReturn(log);
        when(aiTriageService.getPatientTriageLogs(eq(3L), any()))
                .thenReturn(new PageImpl<>(List.of(log), PageRequest.of(0, 20), 1));
        when(aiTriageService.getTriageLogsByUrgency(eq(TriageUrgency.MODERATE), any()))
                .thenReturn(new PageImpl<>(List.of(log), PageRequest.of(0, 20), 1));
        when(aiTriageService.getTriageLogById(999L))
                .thenThrow(new ResourceNotFoundException("AiTriageLog", "id", 999L));

        mockMvc.perform(get("/api/v1/ai-triage/appointment/100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(60));

        mockMvc.perform(get("/api/v1/ai-triage/patient/3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/ai-triage/urgency/MODERATE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].recommendedDepartment").value("General Medicine"));

        mockMvc.perform(get("/api/v1/ai-triage/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void assessEndpointReturnsPreliminaryGuidanceAndRejectsEmptySymptoms() throws Exception {
        AiTriageResponse logDto = AiTriageResponse.from(sampleTriage(88L));
        AiTriageAssessmentResponse assessment = new AiTriageAssessmentResponse(
                logDto,
                "Preliminary routing to General Medicine.",
                null,
                true,
                false,
                AiTriageAssessmentResponse.DISCLAIMER
        );
        when(aiTriageService.assessAndSave(any(AiTriageAssessmentRequest.class)))
                .thenReturn(assessment);

        mockMvc.perform(post("/api/v1/ai-triage/assess")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientId": 3,
                                  "symptoms": "Mild fever and sore throat",
                                  "ageGroup": "ADULT",
                                  "severitySelfRating": 3
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.triage.id").value(88))
                .andExpect(jsonPath("$.aiServiceAvailable").value(true))
                .andExpect(jsonPath("$.fallbackUsed").value(false))
                .andExpect(jsonPath("$.disclaimer").value(AiTriageAssessmentResponse.DISCLAIMER));

        mockMvc.perform(post("/api/v1/ai-triage/assess")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"patientId\": 3, \"symptoms\": \"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.symptoms").exists());
    }
}

package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Feedback;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.FeedbackService;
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

@WebMvcTest(FeedbackController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class FeedbackControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private FeedbackService feedbackService;

    private Feedback sampleFeedback(Long id, boolean anonymous) {
        Patient patient = new Patient();
        patient.setId(3L);

        Hospital hospital = new Hospital();
        hospital.setId(2L);

        Doctor doctor = new Doctor();
        doctor.setId(7L);

        Appointment appointment = new Appointment();
        appointment.setId(100L);

        Feedback feedback = new Feedback();
        feedback.setId(id);
        feedback.setPatient(patient);
        feedback.setHospital(hospital);
        feedback.setDoctor(doctor);
        feedback.setAppointment(appointment);
        feedback.setRating((short) 5);
        feedback.setWaitTimeRating((short) 4);
        feedback.setComments("Smooth check-in and helpful doctor.");
        feedback.setIsAnonymous(anonymous);
        return feedback;
    }

    @Test
    void submitFeedbackReturnsCreatedDto() throws Exception {
        when(feedbackService.submitFeedback(
                any(Feedback.class), eq(3L), eq(2L), eq(7L), eq(100L)))
                .thenReturn(sampleFeedback(15L, false));

        String payload = """
                {
                  "patientId": 3,
                  "hospitalId": 2,
                  "doctorId": 7,
                  "appointmentId": 100,
                  "rating": 5,
                  "waitTimeRating": 4,
                  "comments": "Smooth check-in and helpful doctor.",
                  "isAnonymous": false
                }
                """;

        mockMvc.perform(post("/api/v1/feedback")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(15))
                .andExpect(jsonPath("$.patientId").value(3))
                .andExpect(jsonPath("$.rating").value(5))
                .andExpect(jsonPath("$.comments").value("Smooth check-in and helpful doctor."));
    }

    @Test
    void submitFeedbackInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": null,
                  "hospitalId": 2,
                  "rating": 6,
                  "waitTimeRating": 0
                }
                """;

        mockMvc.perform(post("/api/v1/feedback")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.patientId").exists())
                .andExpect(jsonPath("$.validationErrors.rating").exists())
                .andExpect(jsonPath("$.validationErrors.waitTimeRating").exists());
    }

    @Test
    void submitDuplicateAppointmentFeedbackReturnsConflict() throws Exception {
        when(feedbackService.submitFeedback(
                any(Feedback.class), eq(3L), eq(2L), eq(7L), eq(100L)))
                .thenThrow(new DuplicateResourceException("Feedback", "appointmentId", 100L));

        String payload = """
                {
                  "patientId": 3,
                  "hospitalId": 2,
                  "doctorId": 7,
                  "appointmentId": 100,
                  "rating": 5
                }
                """;

        mockMvc.perform(post("/api/v1/feedback")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void getFeedbackEndpointsAndNotFoundWork() throws Exception {
        Feedback anon = sampleFeedback(16L, true);
        when(feedbackService.getFeedbackById(16L)).thenReturn(anon);
        when(feedbackService.getFeedbackByAppointmentId(100L)).thenReturn(anon);
        when(feedbackService.getHospitalFeedback(eq(2L), any()))
                .thenReturn(new PageImpl<>(List.of(anon), PageRequest.of(0, 20), 1));
        when(feedbackService.getFeedbackById(999L))
                .thenThrow(new ResourceNotFoundException("Feedback", "id", 999L));

        mockMvc.perform(get("/api/v1/feedback/16"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(16))
                .andExpect(jsonPath("$.patientId").doesNotExist());

        mockMvc.perform(get("/api/v1/feedback/appointment/100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appointmentId").value(100));

        mockMvc.perform(get("/api/v1/feedback/hospital/2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/feedback/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

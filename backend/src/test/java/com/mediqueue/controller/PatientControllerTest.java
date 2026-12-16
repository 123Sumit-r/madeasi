package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.PatientService;
import java.time.LocalDate;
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

@WebMvcTest(PatientController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class PatientControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private PatientService patientService;

    private Patient samplePatient(Long id) {
        User user = new User();
        user.setId(10L);

        Patient patient = new Patient();
        patient.setId(id);
        patient.setUser(user);
        patient.setMadeasiHealthId("MID-2026-0001");
        patient.setFullName("Aarav Mehta");
        patient.setDateOfBirth(LocalDate.of(1998, 5, 15));
        patient.setGender(Gender.MALE);
        patient.setBloodGroup(BloodGroup.O_POSITIVE);
        return patient;
    }

    @Test
    void createPatientReturnsCreatedDto() throws Exception {
        when(patientService.createPatient(any(Patient.class), eq(10L)))
                .thenReturn(samplePatient(1L));

        String payload = """
                {
                  "userId": 10,
                  "madeasiHealthId": "MID-2026-0001",
                  "fullName": "Aarav Mehta",
                  "dateOfBirth": "1998-05-15",
                  "gender": "MALE",
                  "bloodGroup": "O_POSITIVE"
                }
                """;

        mockMvc.perform(post("/api/v1/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.userId").value(10))
                .andExpect(jsonPath("$.madeasiHealthId").value("MID-2026-0001"))
                .andExpect(jsonPath("$.fullName").value("Aarav Mehta"));
    }

    @Test
    void createPatientValidationErrorReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "userId": 10,
                  "madeasiHealthId": "",
                  "fullName": "",
                  "dateOfBirth": "2099-01-01",
                  "gender": "MALE"
                }
                """;

        mockMvc.perform(post("/api/v1/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.path").value("/api/v1/patients"))
                .andExpect(jsonPath("$.validationErrors.madeasiHealthId").exists())
                .andExpect(jsonPath("$.validationErrors.fullName").exists())
                .andExpect(jsonPath("$.validationErrors.dateOfBirth").exists());
    }

    @Test
    void createPatientDuplicateHealthIdReturnsConflict() throws Exception {
        when(patientService.createPatient(any(Patient.class), eq(10L)))
                .thenThrow(new DuplicateResourceException("Patient", "madeasiHealthId", "MID-2026-0001"));

        String payload = """
                {
                  "userId": 10,
                  "madeasiHealthId": "MID-2026-0001",
                  "fullName": "Aarav Mehta",
                  "dateOfBirth": "1998-05-15",
                  "gender": "MALE"
                }
                """;

        mockMvc.perform(post("/api/v1/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.error").value("Conflict"));
    }

    @Test
    void getPatientByIdAndHealthIdAndSearchReturnOk() throws Exception {
        Patient patient = samplePatient(1L);
        when(patientService.getPatientById(1L)).thenReturn(patient);
        when(patientService.getPatientByHealthId("MID-2026-0001")).thenReturn(patient);
        when(patientService.existsByHealthId("MID-2026-0001")).thenReturn(true);
        when(patientService.searchPatientsByName(eq("Aarav"), any()))
                .thenReturn(new PageImpl<>(List.of(patient), PageRequest.of(0, 20), 1));

        mockMvc.perform(get("/api/v1/patients/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.madeasiHealthId").value("MID-2026-0001"));

        mockMvc.perform(get("/api/v1/patients/health-id/MID-2026-0001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1));

        mockMvc.perform(get("/api/v1/patients/health-id/MID-2026-0001/exists"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exists").value(true));

        mockMvc.perform(get("/api/v1/patients/search").param("name", "Aarav"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].fullName").value("Aarav Mehta"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void getMissingPatientReturnsNotFound() throws Exception {
        when(patientService.getPatientById(999L))
                .thenThrow(new ResourceNotFoundException("Patient", "id", 999L));

        mockMvc.perform(get("/api/v1/patients/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.path").value("/api/v1/patients/999"));
    }

    @Test
    void updatePatientProfileReturnsOk() throws Exception {
        Patient updated = samplePatient(1L);
        updated.setAddress("22 Park Street");
        when(patientService.updatePatientProfile(eq(1L), any(Patient.class))).thenReturn(updated);

        String payload = """
                {
                  "address": "22 Park Street"
                }
                """;

        mockMvc.perform(put("/api/v1/patients/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.address").value("22 Park Street"));
    }
}

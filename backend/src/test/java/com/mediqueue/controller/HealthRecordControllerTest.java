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
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.HealthRecordService;
import java.util.List;
import java.util.Map;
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

@WebMvcTest(HealthRecordController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class HealthRecordControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private HealthRecordService healthRecordService;

    private HealthRecord sampleRecord(Long id) {
        Patient patient = new Patient();
        patient.setId(3L);

        Doctor doctor = new Doctor();
        doctor.setId(7L);

        Hospital hospital = new Hospital();
        hospital.setId(2L);

        Appointment appointment = new Appointment();
        appointment.setId(100L);

        HealthRecord record = new HealthRecord();
        record.setId(id);
        record.setPatient(patient);
        record.setDoctor(doctor);
        record.setHospital(hospital);
        record.setAppointment(appointment);
        record.setRecordCode("REC-2026-001");
        record.setDiagnosis("Seasonal Viral Fever");
        record.setPrescriptionJson(Map.of("medicine", "Paracetamol 500mg"));
        record.setIsConfidential(false);
        return record;
    }

    @Test
    void createHealthRecordReturnsCreatedDto() throws Exception {
        when(healthRecordService.createHealthRecord(
                any(HealthRecord.class), eq(3L), eq(7L), eq(2L), eq(100L)))
                .thenReturn(sampleRecord(10L));

        String payload = """
                {
                  "patientId": 3,
                  "doctorId": 7,
                  "hospitalId": 2,
                  "appointmentId": 100,
                  "recordCode": "REC-2026-001",
                  "diagnosis": "Seasonal Viral Fever",
                  "prescriptionJson": {"medicine": "Paracetamol 500mg"}
                }
                """;

        mockMvc.perform(post("/api/v1/health-records")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.recordCode").value("REC-2026-001"))
                .andExpect(jsonPath("$.diagnosis").value("Seasonal Viral Fever"))
                .andExpect(jsonPath("$.prescriptionJson.medicine").value("Paracetamol 500mg"));
    }

    @Test
    void createHealthRecordInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": null,
                  "doctorId": 7,
                  "hospitalId": 2,
                  "recordCode": "",
                  "diagnosis": ""
                }
                """;

        mockMvc.perform(post("/api/v1/health-records")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.patientId").exists())
                .andExpect(jsonPath("$.validationErrors.recordCode").exists())
                .andExpect(jsonPath("$.validationErrors.diagnosis").exists());
    }

    @Test
    void createDuplicateRecordReturnsConflict() throws Exception {
        when(healthRecordService.createHealthRecord(
                any(HealthRecord.class), eq(3L), eq(7L), eq(2L), eq(100L)))
                .thenThrow(new DuplicateResourceException("HealthRecord", "recordCode", "REC-2026-001"));

        String payload = """
                {
                  "patientId": 3,
                  "doctorId": 7,
                  "hospitalId": 2,
                  "appointmentId": 100,
                  "recordCode": "REC-2026-001",
                  "diagnosis": "Seasonal Viral Fever"
                }
                """;

        mockMvc.perform(post("/api/v1/health-records")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void getHealthRecordEndpointsAndNotFoundWork() throws Exception {
        HealthRecord record = sampleRecord(10L);
        when(healthRecordService.getHealthRecordById(10L)).thenReturn(record);
        when(healthRecordService.getHealthRecordByCode("REC-2026-001")).thenReturn(record);
        when(healthRecordService.getPatientHealthHistory(eq(3L), any()))
                .thenReturn(new PageImpl<>(List.of(record), PageRequest.of(0, 20), 1));
        when(healthRecordService.getHealthRecordById(999L))
                .thenThrow(new ResourceNotFoundException("HealthRecord", "id", 999L));

        mockMvc.perform(get("/api/v1/health-records/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recordCode").value("REC-2026-001"));

        mockMvc.perform(get("/api/v1/health-records/code/REC-2026-001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(10));

        mockMvc.perform(get("/api/v1/health-records/patient/3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/health-records/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.DiagnosticReportService;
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

@WebMvcTest(DiagnosticReportController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class DiagnosticReportControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private DiagnosticReportService diagnosticReportService;

    private DiagnosticReport sampleReport(Long id, ReportStatus status) {
        Patient patient = new Patient();
        patient.setId(3L);

        Hospital hospital = new Hospital();
        hospital.setId(2L);

        Doctor doctor = new Doctor();
        doctor.setId(7L);

        Appointment appointment = new Appointment();
        appointment.setId(100L);

        HealthRecord record = new HealthRecord();
        record.setId(10L);

        DiagnosticReport report = new DiagnosticReport();
        report.setId(id);
        report.setPatient(patient);
        report.setHospital(hospital);
        report.setOrderedByDoctor(doctor);
        report.setAppointment(appointment);
        report.setHealthRecord(record);
        report.setReportCode("REP-2026-001");
        report.setTestName("Complete Blood Count");
        report.setTestCategory("Hematology");
        report.setSourceType(ReportSourceType.API_INTEGRATION);
        report.setExternalApiRef("EXT-991");
        report.setReportStatus(status);
        report.setStructuredResultJson(Map.of("hemoglobin", "13.8 g/dL"));
        return report;
    }

    @Test
    void createReportReturnsCreatedDto() throws Exception {
        when(diagnosticReportService.createReport(
                any(DiagnosticReport.class), eq(3L), eq(2L), eq(7L), eq(100L), eq(10L)))
                .thenReturn(sampleReport(70L, ReportStatus.ORDERED));

        String payload = """
                {
                  "patientId": 3,
                  "hospitalId": 2,
                  "orderedByDoctorId": 7,
                  "appointmentId": 100,
                  "healthRecordId": 10,
                  "reportCode": "REP-2026-001",
                  "testName": "Complete Blood Count",
                  "testCategory": "Hematology",
                  "sourceType": "API_INTEGRATION",
                  "externalApiRef": "EXT-991",
                  "structuredResultJson": {"hemoglobin": "13.8 g/dL"}
                }
                """;

        mockMvc.perform(post("/api/v1/diagnostic-reports")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(70))
                .andExpect(jsonPath("$.reportCode").value("REP-2026-001"))
                .andExpect(jsonPath("$.sourceType").value("API_INTEGRATION"))
                .andExpect(jsonPath("$.structuredResultJson.hemoglobin").value("13.8 g/dL"));
    }

    @Test
    void createReportInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": 3,
                  "hospitalId": null,
                  "reportCode": "",
                  "testName": "",
                  "testCategory": "Hematology",
                  "sourceType": null
                }
                """;

        mockMvc.perform(post("/api/v1/diagnostic-reports")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.hospitalId").exists())
                .andExpect(jsonPath("$.validationErrors.reportCode").exists())
                .andExpect(jsonPath("$.validationErrors.testName").exists())
                .andExpect(jsonPath("$.validationErrors.sourceType").exists());
    }

    @Test
    void getReportsFilterAndPatchStatusReturnOk() throws Exception {
        DiagnosticReport ordered = sampleReport(70L, ReportStatus.ORDERED);
        DiagnosticReport completed = sampleReport(70L, ReportStatus.COMPLETED);
        completed.setFindingsSummary("Normal ranges");

        when(diagnosticReportService.getReportByCode("REP-2026-001")).thenReturn(ordered);
        when(diagnosticReportService.getPatientReportsBySource(
                eq(3L), eq(ReportSourceType.API_INTEGRATION), any()))
                .thenReturn(new PageImpl<>(List.of(ordered), PageRequest.of(0, 20), 1));
        when(diagnosticReportService.getReportsByHealthRecord(10L)).thenReturn(List.of(ordered));
        when(diagnosticReportService.updateReportStatus(70L, ReportStatus.COMPLETED, "Normal ranges"))
                .thenReturn(completed);

        mockMvc.perform(get("/api/v1/diagnostic-reports/code/REP-2026-001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(70));

        mockMvc.perform(get("/api/v1/diagnostic-reports/patient/3")
                        .param("sourceType", "API_INTEGRATION"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/diagnostic-reports/health-record/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].reportCode").value("REP-2026-001"));

        mockMvc.perform(patch("/api/v1/diagnostic-reports/70/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"COMPLETED\", \"findingsSummary\": \"Normal ranges\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reportStatus").value("COMPLETED"))
                .andExpect(jsonPath("$.findingsSummary").value("Normal ranges"));
    }

    @Test
    void getMissingReportReturnsNotFound() throws Exception {
        when(diagnosticReportService.getReportById(999L))
                .thenThrow(new ResourceNotFoundException("DiagnosticReport", "id", 999L));

        mockMvc.perform(get("/api/v1/diagnostic-reports/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.AuditAction;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.AuditLogService;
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

@WebMvcTest(AuditLogController.class)
@Import(SecurityConfig.class)
class AuditLogControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private AuditLogService auditLogService;

    private AuditLog sampleAuditLog(Long id) {
        User actor = new User();
        actor.setId(1L);

        Patient patient = new Patient();
        patient.setId(3L);

        AuditLog log = new AuditLog();
        log.setId(id);
        log.setActorUser(actor);
        log.setPatient(patient);
        log.setTargetTable("health_records");
        log.setTargetRecordId(10L);
        log.setAction(AuditAction.VIEW);
        log.setIpAddress("127.0.0.1");
        log.setDetailsJson(Map.of("reason", "OPD consultation"));
        return log;
    }

    @Test
    @WithMockUser(roles = "SYSTEM_ADMIN")
    void recordAuditLogReturnsCreatedDto() throws Exception {
        when(auditLogService.recordAuditLog(any(AuditLog.class), eq(1L), eq(3L)))
                .thenReturn(sampleAuditLog(90L));

        String payload = """
                {
                  "actorUserId": 1,
                  "patientId": 3,
                  "targetTable": "health_records",
                  "targetRecordId": 10,
                  "action": "VIEW",
                  "ipAddress": "127.0.0.1",
                  "detailsJson": {"reason": "OPD consultation"}
                }
                """;

        mockMvc.perform(post("/api/v1/audit-logs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(90))
                .andExpect(jsonPath("$.targetTable").value("health_records"))
                .andExpect(jsonPath("$.action").value("VIEW"))
                .andExpect(jsonPath("$.detailsJson.reason").value("OPD consultation"));
    }

    @Test
    @WithMockUser(roles = "SYSTEM_ADMIN")
    void recordAuditLogInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "targetTable": "",
                  "action": null
                }
                """;

        mockMvc.perform(post("/api/v1/audit-logs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.targetTable").exists())
                .andExpect(jsonPath("$.validationErrors.action").exists());
    }

    @Test
    @WithMockUser(roles = "SYSTEM_ADMIN")
    void queryAuditLogsAndNotFoundWork() throws Exception {
        AuditLog log = sampleAuditLog(90L);
        when(auditLogService.getPatientAuditLogs(eq(3L), any()))
                .thenReturn(new PageImpl<>(List.of(log), PageRequest.of(0, 20), 1));
        when(auditLogService.getAuditLogsByTarget(eq("health_records"), eq(10L), any()))
                .thenReturn(new PageImpl<>(List.of(log), PageRequest.of(0, 20), 1));
        when(auditLogService.getAuditLogsByAction(eq(AuditAction.VIEW), any()))
                .thenReturn(new PageImpl<>(List.of(log), PageRequest.of(0, 20), 1));
        when(auditLogService.getAuditLogById(999L))
                .thenThrow(new ResourceNotFoundException("AuditLog", "id", 999L));

        mockMvc.perform(get("/api/v1/audit-logs/patient/3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/audit-logs/target")
                        .param("targetTable", "health_records")
                        .param("targetRecordId", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].targetRecordId").value(10));

        mockMvc.perform(get("/api/v1/audit-logs/action/VIEW"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].action").value("VIEW"));

        mockMvc.perform(get("/api/v1/audit-logs/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void unauthenticatedReturns401AndNonAdminReturns403() throws Exception {
        mockMvc.perform(get("/api/v1/audit-logs/patient/3"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    @WithMockUser(roles = "PATIENT")
    void nonAdminRoleCannotAccessAuditLogs() throws Exception {
        mockMvc.perform(get("/api/v1/audit-logs/patient/3"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }
}

package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.HospitalService;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.HospitalServiceManagementService;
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

@WebMvcTest(HospitalServiceController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class HospitalServiceControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private HospitalServiceManagementService hospitalServiceManagementService;

    private HospitalService sampleService(Long id, boolean available, int slots, BigDecimal fee) {
        Hospital hospital = new Hospital();
        hospital.setId(2L);

        HospitalService service = new HospitalService();
        service.setId(id);
        service.setHospital(hospital);
        service.setServiceName("MRI Brain Scan");
        service.setDepartment("Radiology");
        service.setIsAvailable(available);
        service.setAvailableSlots(slots);
        service.setBaseFee(fee);
        service.setOperatingHours("08:00-20:00");
        return service;
    }

    @Test
    void createHospitalServiceReturnsCreatedDto() throws Exception {
        when(hospitalServiceManagementService.createHospitalService(
                any(HospitalService.class), eq(2L)))
                .thenReturn(sampleService(40L, true, 12, new BigDecimal("3500.00")));

        String payload = """
                {
                  "hospitalId": 2,
                  "serviceName": "MRI Brain Scan",
                  "department": "Radiology",
                  "isAvailable": true,
                  "availableSlots": 12,
                  "baseFee": 3500.00,
                  "operatingHours": "08:00-20:00"
                }
                """;

        mockMvc.perform(post("/api/v1/hospital-services")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(40))
                .andExpect(jsonPath("$.serviceName").value("MRI Brain Scan"))
                .andExpect(jsonPath("$.department").value("Radiology"))
                .andExpect(jsonPath("$.availableSlots").value(12))
                .andExpect(jsonPath("$.baseFee").value(3500.00));
    }

    @Test
    void createHospitalServiceInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "hospitalId": null,
                  "serviceName": "",
                  "department": "",
                  "availableSlots": -1,
                  "baseFee": -10.00
                }
                """;

        mockMvc.perform(post("/api/v1/hospital-services")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.hospitalId").exists())
                .andExpect(jsonPath("$.validationErrors.serviceName").exists())
                .andExpect(jsonPath("$.validationErrors.department").exists())
                .andExpect(jsonPath("$.validationErrors.availableSlots").exists())
                .andExpect(jsonPath("$.validationErrors.baseFee").exists());
    }

    @Test
    void createDuplicateHospitalServiceReturnsConflict() throws Exception {
        when(hospitalServiceManagementService.createHospitalService(
                any(HospitalService.class), eq(2L)))
                .thenThrow(new DuplicateResourceException(
                        "HospitalService", "serviceName", "MRI Brain Scan"));

        String payload = """
                {
                  "hospitalId": 2,
                  "serviceName": "MRI Brain Scan",
                  "department": "Radiology"
                }
                """;

        mockMvc.perform(post("/api/v1/hospital-services")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void getServicesPatchAvailabilityAndNotFoundWork() throws Exception {
        HospitalService initial = sampleService(40L, true, 12, new BigDecimal("3500.00"));
        HospitalService updated = sampleService(40L, false, 0, new BigDecimal("3800.00"));

        when(hospitalServiceManagementService.getServiceByHospitalAndName(2L, "MRI Brain Scan"))
                .thenReturn(initial);
        when(hospitalServiceManagementService.getAvailableServicesByHospital(2L))
                .thenReturn(List.of(initial));
        when(hospitalServiceManagementService.getAvailableServicesByDepartment(
                eq(2L), eq("Radiology"), any()))
                .thenReturn(new PageImpl<>(List.of(initial), PageRequest.of(0, 20), 1));
        when(hospitalServiceManagementService.updateAvailabilityAndSlots(
                40L, false, 0, new BigDecimal("3800.00")))
                .thenReturn(updated);
        when(hospitalServiceManagementService.getServiceById(999L))
                .thenThrow(new ResourceNotFoundException("HospitalService", "id", 999L));

        mockMvc.perform(get("/api/v1/hospital-services/hospital/2/by-name")
                        .param("serviceName", "MRI Brain Scan"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(40));

        mockMvc.perform(get("/api/v1/hospital-services/hospital/2/available"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].serviceName").value("MRI Brain Scan"));

        mockMvc.perform(get("/api/v1/hospital-services/hospital/2/department/Radiology"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(patch("/api/v1/hospital-services/40/availability")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"available\": false, \"availableSlots\": 0, \"baseFee\": 3800.00}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isAvailable").value(false))
                .andExpect(jsonPath("$.availableSlots").value(0))
                .andExpect(jsonPath("$.baseFee").value(3800.00));

        mockMvc.perform(get("/api/v1/hospital-services/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

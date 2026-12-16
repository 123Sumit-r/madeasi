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
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.HospitalService;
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

@WebMvcTest(HospitalController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class HospitalControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private HospitalService hospitalService;

    private Hospital sampleHospital(Long id) {
        User admin = new User();
        admin.setId(5L);

        Hospital hospital = new Hospital();
        hospital.setId(id);
        hospital.setAdminUser(admin);
        hospital.setRegistrationNumber("HOSP-DEL-001");
        hospital.setName("MADEASI City Care Hospital");
        hospital.setHospitalType(HospitalType.MULTI_SPECIALTY);
        hospital.setEmail("care@madeasihosp.org");
        hospital.setPhone("+911122334455");
        hospital.setAddressLine("10 Health Avenue");
        hospital.setCity("New Delhi");
        hospital.setState("Delhi");
        hospital.setPincode("110001");
        hospital.setTotalBeds(200);
        hospital.setAvailableIcuBeds(25);
        hospital.setEmergencyAvailable(true);
        hospital.setIsVerified(true);
        hospital.setIsActive(true);
        return hospital;
    }

    @Test
    void registerHospitalReturnsCreatedDto() throws Exception {
        when(hospitalService.registerHospital(any(Hospital.class), eq(5L)))
                .thenReturn(sampleHospital(2L));

        String payload = """
                {
                  "adminUserId": 5,
                  "registrationNumber": "HOSP-DEL-001",
                  "name": "MADEASI City Care Hospital",
                  "hospitalType": "MULTI_SPECIALTY",
                  "email": "care@madeasihosp.org",
                  "phone": "+911122334455",
                  "addressLine": "10 Health Avenue",
                  "city": "New Delhi",
                  "state": "Delhi",
                  "pincode": "110001",
                  "totalBeds": 200,
                  "availableIcuBeds": 25,
                  "emergencyAvailable": true
                }
                """;

        mockMvc.perform(post("/api/v1/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(2))
                .andExpect(jsonPath("$.registrationNumber").value("HOSP-DEL-001"))
                .andExpect(jsonPath("$.name").value("MADEASI City Care Hospital"));
    }

    @Test
    void registerHospitalInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "registrationNumber": "",
                  "name": "",
                  "hospitalType": null,
                  "phone": "",
                  "addressLine": "",
                  "city": "",
                  "state": "",
                  "pincode": ""
                }
                """;

        mockMvc.perform(post("/api/v1/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.registrationNumber").exists())
                .andExpect(jsonPath("$.validationErrors.name").exists())
                .andExpect(jsonPath("$.validationErrors.hospitalType").exists());
    }

    @Test
    void registerDuplicateHospitalReturnsConflict() throws Exception {
        when(hospitalService.registerHospital(any(Hospital.class), eq(5L)))
                .thenThrow(new DuplicateResourceException(
                        "Hospital", "registrationNumber", "HOSP-DEL-001"));

        String payload = """
                {
                  "adminUserId": 5,
                  "registrationNumber": "HOSP-DEL-001",
                  "name": "MADEASI City Care Hospital",
                  "hospitalType": "MULTI_SPECIALTY",
                  "phone": "+911122334455",
                  "addressLine": "10 Health Avenue",
                  "city": "New Delhi",
                  "state": "Delhi",
                  "pincode": "110001"
                }
                """;

        mockMvc.perform(post("/api/v1/hospitals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void queryAndUpdateBedsReturnOkAndNotFound() throws Exception {
        Hospital hospital = sampleHospital(2L);
        Hospital updated = sampleHospital(2L);
        updated.setAvailableIcuBeds(30);

        when(hospitalService.getHospitalsByCity(eq("New Delhi"), any()))
                .thenReturn(new PageImpl<>(List.of(hospital), PageRequest.of(0, 20), 1));
        when(hospitalService.updateBedCapacity(2L, 200, 30, true)).thenReturn(updated);
        when(hospitalService.getHospitalById(999L))
                .thenThrow(new ResourceNotFoundException("Hospital", "id", 999L));

        mockMvc.perform(get("/api/v1/hospitals/city/New Delhi"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(patch("/api/v1/hospitals/2/beds")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"totalBeds\": 200, \"availableIcuBeds\": 30, \"emergencyAvailable\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableIcuBeds").value(30));

        mockMvc.perform(get("/api/v1/hospitals/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

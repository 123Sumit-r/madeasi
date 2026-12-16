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
import com.mediqueue.entity.User;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.DoctorService;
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

@WebMvcTest(DoctorController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class DoctorControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private DoctorService doctorService;

    private Doctor sampleDoctor(Long id) {
        User user = new User();
        user.setId(20L);

        Hospital hospital = new Hospital();
        hospital.setId(5L);

        Doctor doctor = new Doctor();
        doctor.setId(id);
        doctor.setUser(user);
        doctor.setHospital(hospital);
        doctor.setMedicalLicenseNo("MCI-2026-8801");
        doctor.setFullName("Dr. Kavita Rao");
        doctor.setSpecialization("Cardiology");
        doctor.setDepartment("Cardiology");
        doctor.setQualification("MD, DM Cardiology");
        doctor.setExperienceYears(9);
        doctor.setConsultationFee(new BigDecimal("700.00"));
        doctor.setEmergencyPriorityFee(new BigDecimal("1200.00"));
        doctor.setAvgConsultationMins(15);
        doctor.setIsAvailable(true);
        return doctor;
    }

    @Test
    void registerDoctorReturnsCreatedDto() throws Exception {
        when(doctorService.registerDoctor(any(Doctor.class), eq(20L), eq(5L)))
                .thenReturn(sampleDoctor(1L));

        String payload = """
                {
                  "userId": 20,
                  "hospitalId": 5,
                  "medicalLicenseNo": "MCI-2026-8801",
                  "fullName": "Dr. Kavita Rao",
                  "specialization": "Cardiology",
                  "department": "Cardiology",
                  "qualification": "MD, DM Cardiology",
                  "experienceYears": 9,
                  "consultationFee": 700.00
                }
                """;

        mockMvc.perform(post("/api/v1/doctors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.userId").value(20))
                .andExpect(jsonPath("$.hospitalId").value(5))
                .andExpect(jsonPath("$.medicalLicenseNo").value("MCI-2026-8801"));
    }

    @Test
    void registerDoctorInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "userId": null,
                  "hospitalId": 5,
                  "medicalLicenseNo": "",
                  "fullName": "Dr. Test",
                  "specialization": "",
                  "department": "OPD",
                  "qualification": "MBBS",
                  "experienceYears": -1
                }
                """;

        mockMvc.perform(post("/api/v1/doctors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.userId").exists())
                .andExpect(jsonPath("$.validationErrors.medicalLicenseNo").exists())
                .andExpect(jsonPath("$.validationErrors.experienceYears").exists());
    }

    @Test
    void getDoctorEndpointsAndAvailabilityUpdateReturnOk() throws Exception {
        Doctor doctor = sampleDoctor(1L);
        when(doctorService.getDoctorById(1L)).thenReturn(doctor);
        when(doctorService.getDoctorByMedicalLicenseNo("MCI-2026-8801")).thenReturn(doctor);
        when(doctorService.getAvailableDoctorsByHospital(5L)).thenReturn(List.of(doctor));
        when(doctorService.searchAvailableDoctorsBySpecialization(eq("Cardio"), any()))
                .thenReturn(new PageImpl<>(List.of(doctor), PageRequest.of(0, 20), 1));

        Doctor unavailable = sampleDoctor(1L);
        unavailable.setIsAvailable(false);
        when(doctorService.updateAvailability(1L, false)).thenReturn(unavailable);

        mockMvc.perform(get("/api/v1/doctors/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Dr. Kavita Rao"));

        mockMvc.perform(get("/api/v1/doctors/license/MCI-2026-8801"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1));

        mockMvc.perform(get("/api/v1/doctors/hospital/5/available"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].medicalLicenseNo").value("MCI-2026-8801"));

        mockMvc.perform(get("/api/v1/doctors/search").param("specialization", "Cardio"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(patch("/api/v1/doctors/1/availability")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isAvailable").value(false));
    }

    @Test
    void getMissingDoctorReturnsNotFound() throws Exception {
        when(doctorService.getDoctorById(404L))
                .thenThrow(new ResourceNotFoundException("Doctor", "id", 404L));

        mockMvc.perform(get("/api/v1/doctors/404"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.path").value("/api/v1/doctors/404"));
    }
}

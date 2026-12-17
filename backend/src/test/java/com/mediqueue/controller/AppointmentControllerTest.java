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
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.AppointmentService;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AppointmentController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class AppointmentControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private AppointmentService appointmentService;

    private Appointment sampleAppointment(Long id, Integer token, AppointmentStatus status) {
        Patient patient = new Patient();
        patient.setId(3L);

        Doctor doctor = new Doctor();
        doctor.setId(7L);

        Hospital hospital = new Hospital();
        hospital.setId(2L);

        Appointment appointment = new Appointment();
        appointment.setId(id);
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setHospital(hospital);
        appointment.setAppointmentDate(LocalDate.of(2026, 12, 10));
        appointment.setSlotTime(LocalTime.of(10, 30));
        appointment.setTokenNumber(token);
        appointment.setAppointmentType(AppointmentType.REGULAR_OPD);
        appointment.setIsEmergencyPriority(false);
        appointment.setPriorityLevel((short) 3);
        appointment.setStatus(status);
        return appointment;
    }

    @Test
    void createAppointmentReturnsCreatedDto() throws Exception {
        when(appointmentService.createAppointment(any(Appointment.class), eq(3L), eq(7L), eq(2L)))
                .thenReturn(sampleAppointment(100L, 1, AppointmentStatus.WAITING));

        String payload = """
                {
                  "patientId": 3,
                  "doctorId": 7,
                  "hospitalId": 2,
                  "appointmentDate": "2026-12-10",
                  "slotTime": "10:30:00",
                  "chiefComplaint": "Fever and cough"
                }
                """;

        mockMvc.perform(post("/api/v1/appointments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(100))
                .andExpect(jsonPath("$.patientId").value(3))
                .andExpect(jsonPath("$.doctorId").value(7))
                .andExpect(jsonPath("$.hospitalId").value(2))
                .andExpect(jsonPath("$.tokenNumber").value(1))
                .andExpect(jsonPath("$.status").value("WAITING"));
    }

    @Test
    void createAppointmentInvalidPriorityReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": null,
                  "doctorId": 7,
                  "hospitalId": 2,
                  "appointmentDate": "2026-12-10",
                  "priorityLevel": 9
                }
                """;

        mockMvc.perform(post("/api/v1/appointments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.patientId").exists())
                .andExpect(jsonPath("$.validationErrors.priorityLevel").exists());
    }

    @Test
    void getQueueCountAndStatusAndPriorityUpdatesReturnOk() throws Exception {
        LocalDate date = LocalDate.of(2026, 12, 10);
        Appointment appt = sampleAppointment(100L, 2, AppointmentStatus.WAITING);
        Appointment completed = sampleAppointment(100L, 2, AppointmentStatus.COMPLETED);
        Appointment prioritized = sampleAppointment(100L, 2, AppointmentStatus.WAITING);
        prioritized.setIsEmergencyPriority(true);
        prioritized.setPriorityLevel((short) 1);

        when(appointmentService.getAppointmentById(100L)).thenReturn(appt);
        when(authz.canReadDoctorQueue(any(), eq(7L), eq(2L))).thenReturn(true);
        when(appointmentService.getDoctorQueue(2L, 7L, date, true)).thenReturn(List.of(appt));
        when(appointmentService.countDoctorAppointmentsByStatus(2L, 7L, date, AppointmentStatus.WAITING))
                .thenReturn(1L);
        when(appointmentService.updateAppointmentStatus(100L, AppointmentStatus.COMPLETED))
                .thenReturn(completed);
        when(appointmentService.updateAppointmentPriority(100L, true, (short) 1))
                .thenReturn(prioritized);

        mockMvc.perform(get("/api/v1/appointments/100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenNumber").value(2));

        mockMvc.perform(get("/api/v1/appointments/queue")
                        .param("hospitalId", "2")
                        .param("doctorId", "7")
                        .param("date", "2026-12-10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(100));

        mockMvc.perform(get("/api/v1/appointments/queue/count")
                        .param("hospitalId", "2")
                        .param("doctorId", "7")
                        .param("date", "2026-12-10")
                        .param("status", "WAITING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(1));

        mockMvc.perform(patch("/api/v1/appointments/100/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"COMPLETED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        mockMvc.perform(patch("/api/v1/appointments/100/priority")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"emergencyPriority\": true, \"priorityLevel\": 1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isEmergencyPriority").value(true))
                .andExpect(jsonPath("$.priorityLevel").value(1));
    }

    @Test
    void invalidOperationAndNotFoundHandledByGlobalExceptionHandler() throws Exception {
        when(appointmentService.getAppointmentById(999L))
                .thenThrow(new ResourceNotFoundException("Appointment", "id", 999L));
        when(appointmentService.updateAppointmentPriority(100L, true, (short) 1))
                .thenThrow(new InvalidOperationException("Invalid priority transition"));

        mockMvc.perform(get("/api/v1/appointments/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));

        mockMvc.perform(patch("/api/v1/appointments/100/priority")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"emergencyPriority\": true, \"priorityLevel\": 1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Invalid priority transition"));
    }

    @Test
    void availabilityCancelAndRescheduleEndpointsWork() throws Exception {
        LocalDate date = LocalDate.now().plusDays(1);
        Appointment cancelled = sampleAppointment(100L, 1, AppointmentStatus.CANCELLED);
        Appointment rescheduled = sampleAppointment(100L, 2, AppointmentStatus.BOOKED);
        rescheduled.setAppointmentDate(date);
        rescheduled.setSlotTime(LocalTime.of(14, 0));

        when(appointmentService.getAvailableSlots(2L, 7L, date))
                .thenReturn(List.of(LocalTime.of(9, 0), LocalTime.of(14, 0)));
        when(appointmentService.cancelAppointment(100L)).thenReturn(cancelled);
        when(appointmentService.rescheduleAppointment(100L, date, LocalTime.of(14, 0)))
                .thenReturn(rescheduled);

        mockMvc.perform(get("/api/v1/appointments/availability")
                        .param("hospitalId", "2")
                        .param("doctorId", "7")
                        .param("date", date.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("09:00:00"))
                .andExpect(jsonPath("$[1]").value("14:00:00"));

        mockMvc.perform(patch("/api/v1/appointments/100/cancel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        mockMvc.perform(patch("/api/v1/appointments/100/reschedule")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"appointmentDate\": \"" + date + "\", \"slotTime\": \"14:00:00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("BOOKED"))
                .andExpect(jsonPath("$.slotTime").value("14:00:00"));
    }
}

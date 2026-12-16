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
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.enums.PaymentCategory;
import com.mediqueue.entity.enums.PaymentMethod;
import com.mediqueue.entity.enums.PaymentStatus;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.PaymentService;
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

@WebMvcTest(PaymentController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class PaymentControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private PaymentService paymentService;

    private Payment samplePayment(Long id, PaymentStatus status) {
        Patient patient = new Patient();
        patient.setId(3L);

        Hospital hospital = new Hospital();
        hospital.setId(2L);

        Appointment appointment = new Appointment();
        appointment.setId(100L);

        Payment payment = new Payment();
        payment.setId(id);
        payment.setPatient(patient);
        payment.setHospital(hospital);
        payment.setAppointment(appointment);
        payment.setPaymentReference("PAY-2026-001");
        payment.setGatewayOrderId("order_100");
        payment.setPaymentCategory(PaymentCategory.EMERGENCY_PRIORITY_FEE);
        payment.setAmount(new BigDecimal("1000.00"));
        payment.setCurrency("INR");
        payment.setPaymentMethod(PaymentMethod.UPI);
        payment.setStatus(status);
        return payment;
    }

    @Test
    void createPaymentReturnsCreatedDto() throws Exception {
        when(paymentService.createPayment(any(Payment.class), eq(3L), eq(2L), eq(100L)))
                .thenReturn(samplePayment(50L, PaymentStatus.PENDING));

        String payload = """
                {
                  "appointmentId": 100,
                  "patientId": 3,
                  "hospitalId": 2,
                  "paymentReference": "PAY-2026-001",
                  "gatewayOrderId": "order_100",
                  "paymentCategory": "EMERGENCY_PRIORITY_FEE",
                  "amount": 1000.00,
                  "currency": "INR",
                  "paymentMethod": "UPI"
                }
                """;

        mockMvc.perform(post("/api/v1/payments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(50))
                .andExpect(jsonPath("$.paymentReference").value("PAY-2026-001"))
                .andExpect(jsonPath("$.amount").value(1000.00))
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void createPaymentInvalidAmountReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "patientId": 3,
                  "hospitalId": 2,
                  "paymentReference": "",
                  "paymentCategory": "OPD_CONSULTATION",
                  "amount": 0.00
                }
                """;

        mockMvc.perform(post("/api/v1/payments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.paymentReference").exists())
                .andExpect(jsonPath("$.validationErrors.amount").exists());
    }

    @Test
    void getPaymentByReferenceStatusFilterAndPatchReturnOk() throws Exception {
        Payment pending = samplePayment(50L, PaymentStatus.PENDING);
        Payment success = samplePayment(50L, PaymentStatus.SUCCESS);
        success.setGatewayPaymentId("pay_xyz");

        when(paymentService.getPaymentByReference("PAY-2026-001")).thenReturn(pending);
        when(paymentService.getPatientPaymentsByStatus(eq(3L), eq(PaymentStatus.SUCCESS), any()))
                .thenReturn(new PageImpl<>(List.of(success), PageRequest.of(0, 20), 1));
        when(paymentService.updatePaymentStatus(50L, PaymentStatus.SUCCESS, "pay_xyz"))
                .thenReturn(success);

        mockMvc.perform(get("/api/v1/payments/reference/PAY-2026-001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(50));

        mockMvc.perform(get("/api/v1/payments/patient/3").param("status", "SUCCESS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("SUCCESS"));

        mockMvc.perform(patch("/api/v1/payments/50/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"SUCCESS\", \"gatewayPaymentId\": \"pay_xyz\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.gatewayPaymentId").value("pay_xyz"));
    }

    @Test
    void getMissingPaymentReturnsNotFound() throws Exception {
        when(paymentService.getPaymentById(999L))
                .thenThrow(new ResourceNotFoundException("Payment", "id", 999L));

        mockMvc.perform(get("/api/v1/payments/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

package com.mediqueue.controller;

import com.mediqueue.dto.PagedResponse;
import com.mediqueue.dto.PaymentCreateRequest;
import com.mediqueue.dto.PaymentResponse;
import com.mediqueue.dto.PaymentStatusUpdateRequest;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.enums.PaymentStatus;
import com.mediqueue.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #request.patientId()) or @authz.isHospitalAdmin(authentication, #request.hospitalId())")
    public ResponseEntity<PaymentResponse> createPayment(
            @Valid @RequestBody PaymentCreateRequest request) {
        Payment payment = new Payment();
        payment.setPaymentReference(request.paymentReference());
        payment.setGatewayOrderId(request.gatewayOrderId());
        payment.setPaymentCategory(request.paymentCategory());
        payment.setAmount(request.amount());
        if (request.currency() != null && !request.currency().isBlank()) {
            payment.setCurrency(request.currency());
        }
        payment.setPaymentMethod(request.paymentMethod());

        Payment saved = paymentService.createPayment(
                payment,
                request.patientId(),
                request.hospitalId(),
                request.appointmentId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(PaymentResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPayment(authentication, #id)")
    public ResponseEntity<PaymentResponse> getPaymentById(@PathVariable Long id) {
        return ResponseEntity.ok(PaymentResponse.from(paymentService.getPaymentById(id)));
    }

    @GetMapping("/reference/{paymentReference}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPaymentByReference(authentication, #paymentReference)")
    public ResponseEntity<PaymentResponse> getPaymentByReference(
            @PathVariable String paymentReference) {
        return ResponseEntity.ok(
                PaymentResponse.from(paymentService.getPaymentByReference(paymentReference)));
    }

    @GetMapping("/gateway-order/{gatewayOrderId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessPaymentByGatewayOrder(authentication, #gatewayOrderId)")
    public ResponseEntity<PaymentResponse> getPaymentByGatewayOrderId(
            @PathVariable String gatewayOrderId) {
        return ResponseEntity.ok(
                PaymentResponse.from(paymentService.getPaymentByGatewayOrderId(gatewayOrderId)));
    }

    @GetMapping("/appointment/{appointmentId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #appointmentId)")
    public ResponseEntity<PaymentResponse> getPaymentByAppointmentId(
            @PathVariable Long appointmentId) {
        return ResponseEntity.ok(
                PaymentResponse.from(paymentService.getPaymentByAppointmentId(appointmentId)));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #patientId)")
    public ResponseEntity<PagedResponse<PaymentResponse>> getPatientPayments(
            @PathVariable Long patientId,
            @RequestParam(required = false) PaymentStatus status,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Payment> page = status != null
                ? paymentService.getPatientPaymentsByStatus(patientId, status, pageable)
                : paymentService.getPatientPayments(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, PaymentResponse::from));
    }

    @GetMapping("/hospital/{hospitalId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<PagedResponse<PaymentResponse>> getHospitalPayments(
            @PathVariable Long hospitalId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Payment> page = paymentService.getHospitalPayments(hospitalId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, PaymentResponse::from));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canManagePayment(authentication, #id)")
    public ResponseEntity<PaymentResponse> updatePaymentStatus(
            @PathVariable Long id,
            @Valid @RequestBody PaymentStatusUpdateRequest request) {
        Payment updated = paymentService.updatePaymentStatus(
                id,
                request.status(),
                request.gatewayPaymentId()
        );
        return ResponseEntity.ok(PaymentResponse.from(updated));
    }
}

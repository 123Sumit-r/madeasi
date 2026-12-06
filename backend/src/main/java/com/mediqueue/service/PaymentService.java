package com.mediqueue.service;

import com.mediqueue.entity.Payment;
import com.mediqueue.entity.enums.PaymentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface PaymentService {

    Payment createPayment(Payment payment, Long patientId, Long hospitalId, Long appointmentId);

    Payment getPaymentById(Long id);

    Payment getPaymentByReference(String paymentReference);

    Payment getPaymentByGatewayOrderId(String gatewayOrderId);

    Payment getPaymentByAppointmentId(Long appointmentId);

    Page<Payment> getPatientPayments(Long patientId, Pageable pageable);

    Page<Payment> getPatientPaymentsByStatus(
            Long patientId,
            PaymentStatus status,
            Pageable pageable
    );

    Page<Payment> getHospitalPayments(Long hospitalId, Pageable pageable);

    Payment updatePaymentStatus(Long id, PaymentStatus status, String gatewayPaymentId);
}

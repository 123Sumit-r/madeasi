package com.mediqueue.dto;

import com.mediqueue.entity.Payment;
import com.mediqueue.entity.enums.PaymentCategory;
import com.mediqueue.entity.enums.PaymentMethod;
import com.mediqueue.entity.enums.PaymentStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record PaymentResponse(
        Long id,
        Long appointmentId,
        Long patientId,
        Long hospitalId,
        String paymentReference,
        String gatewayOrderId,
        String gatewayPaymentId,
        PaymentCategory paymentCategory,
        BigDecimal amount,
        String currency,
        PaymentMethod paymentMethod,
        PaymentStatus status,
        OffsetDateTime paidAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static PaymentResponse from(Payment payment) {
        return new PaymentResponse(
                payment.getId(),
                payment.getAppointment() != null ? payment.getAppointment().getId() : null,
                payment.getPatient() != null ? payment.getPatient().getId() : null,
                payment.getHospital() != null ? payment.getHospital().getId() : null,
                payment.getPaymentReference(),
                payment.getGatewayOrderId(),
                payment.getGatewayPaymentId(),
                payment.getPaymentCategory(),
                payment.getAmount(),
                payment.getCurrency(),
                payment.getPaymentMethod(),
                payment.getStatus(),
                payment.getPaidAt(),
                payment.getCreatedAt(),
                payment.getUpdatedAt()
        );
    }
}

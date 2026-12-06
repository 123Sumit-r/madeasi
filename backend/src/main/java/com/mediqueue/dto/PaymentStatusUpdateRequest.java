package com.mediqueue.dto;

import com.mediqueue.entity.enums.PaymentStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PaymentStatusUpdateRequest(
        @NotNull(message = "Payment status is required")
        PaymentStatus status,

        @Size(max = 120)
        String gatewayPaymentId
) {
}

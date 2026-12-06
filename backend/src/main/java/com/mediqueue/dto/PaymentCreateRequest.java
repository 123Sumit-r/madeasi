package com.mediqueue.dto;

import com.mediqueue.entity.enums.PaymentCategory;
import com.mediqueue.entity.enums.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record PaymentCreateRequest(
        Long appointmentId,

        @NotNull(message = "Patient ID is required")
        Long patientId,

        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        @NotBlank(message = "Payment reference is required")
        @Size(max = 100)
        String paymentReference,

        @Size(max = 120)
        String gatewayOrderId,

        @NotNull(message = "Payment category is required")
        PaymentCategory paymentCategory,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than zero")
        BigDecimal amount,

        @Size(max = 10)
        String currency,

        PaymentMethod paymentMethod
) {
}

package com.mediqueue.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record HospitalServiceCreateRequest(
        @NotNull(message = "Hospital ID is required")
        Long hospitalId,

        @NotBlank(message = "Service name is required")
        @Size(max = 150)
        String serviceName,

        @NotBlank(message = "Department is required")
        @Size(max = 120)
        String department,

        Boolean isAvailable,

        @Min(value = 0, message = "Available slots cannot be negative")
        Integer availableSlots,

        @DecimalMin(value = "0.00", message = "Base fee cannot be negative")
        BigDecimal baseFee,

        @Size(max = 100)
        String operatingHours
) {
}

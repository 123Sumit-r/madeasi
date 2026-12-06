package com.mediqueue.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;

public record HospitalServiceUpdateRequest(
        Boolean available,

        @Min(value = 0, message = "Available slots cannot be negative")
        Integer availableSlots,

        @DecimalMin(value = "0.00", message = "Base fee cannot be negative")
        BigDecimal baseFee
) {
}

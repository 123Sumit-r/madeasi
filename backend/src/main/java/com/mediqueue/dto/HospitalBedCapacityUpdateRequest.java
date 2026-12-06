package com.mediqueue.dto;

import jakarta.validation.constraints.Min;

public record HospitalBedCapacityUpdateRequest(
        @Min(value = 0, message = "Total beds cannot be negative")
        Integer totalBeds,

        @Min(value = 0, message = "Available ICU beds cannot be negative")
        Integer availableIcuBeds,

        Boolean emergencyAvailable
) {
}

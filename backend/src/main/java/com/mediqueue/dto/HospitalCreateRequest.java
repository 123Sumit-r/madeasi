package com.mediqueue.dto;

import com.mediqueue.entity.enums.HospitalType;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record HospitalCreateRequest(
        Long adminUserId,

        @NotBlank(message = "Registration number is required")
        @Size(max = 100)
        String registrationNumber,

        @NotBlank(message = "Hospital name is required")
        @Size(max = 200)
        String name,

        @NotNull(message = "Hospital type is required")
        HospitalType hospitalType,

        @Email(message = "Valid email is required")
        @Size(max = 255)
        String email,

        @NotBlank(message = "Phone is required")
        @Size(max = 20)
        String phone,

        @NotBlank(message = "Address line is required")
        String addressLine,

        @NotBlank(message = "City is required")
        @Size(max = 100)
        String city,

        @NotBlank(message = "State is required")
        @Size(max = 100)
        String state,

        @NotBlank(message = "Pincode is required")
        @Size(max = 15)
        String pincode,

        @Min(value = 0, message = "Total beds cannot be negative")
        Integer totalBeds,

        @Min(value = 0, message = "Available ICU beds cannot be negative")
        Integer availableIcuBeds,

        Boolean emergencyAvailable
) {
}

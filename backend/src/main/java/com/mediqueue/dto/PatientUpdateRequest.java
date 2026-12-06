package com.mediqueue.dto;

import com.mediqueue.entity.enums.BloodGroup;
import jakarta.validation.constraints.Size;

public record PatientUpdateRequest(
        @Size(max = 150)
        String fullName,

        BloodGroup bloodGroup,

        @Size(max = 150)
        String emergencyContactName,

        @Size(max = 20)
        String emergencyContactPhone,

        String address,
        String allergiesSummary,
        String chronicConditions
) {
}

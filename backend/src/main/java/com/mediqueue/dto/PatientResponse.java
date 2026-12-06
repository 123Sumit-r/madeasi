package com.mediqueue.dto;

import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public record PatientResponse(
        Long id,
        Long userId,
        String madeasiHealthId,
        String fullName,
        LocalDate dateOfBirth,
        Gender gender,
        BloodGroup bloodGroup,
        String emergencyContactName,
        String emergencyContactPhone,
        String address,
        String allergiesSummary,
        String chronicConditions,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static PatientResponse from(Patient patient) {
        return new PatientResponse(
                patient.getId(),
                patient.getUser() != null ? patient.getUser().getId() : null,
                patient.getMadeasiHealthId(),
                patient.getFullName(),
                patient.getDateOfBirth(),
                patient.getGender(),
                patient.getBloodGroup(),
                patient.getEmergencyContactName(),
                patient.getEmergencyContactPhone(),
                patient.getAddress(),
                patient.getAllergiesSummary(),
                patient.getChronicConditions(),
                patient.getCreatedAt(),
                patient.getUpdatedAt()
        );
    }
}

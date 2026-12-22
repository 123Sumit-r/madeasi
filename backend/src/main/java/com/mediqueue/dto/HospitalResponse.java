package com.mediqueue.dto;

import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.enums.HospitalType;
import java.time.OffsetDateTime;

public record HospitalResponse(
        Long id,
        Long adminUserId,
        String registrationNumber,
        String name,
        HospitalType hospitalType,
        String email,
        String phone,
        String addressLine,
        String city,
        String state,
        String pincode,
        Integer totalBeds,
        Integer availableIcuBeds,
        Boolean emergencyAvailable,
        Boolean isVerified,
        Boolean isActive,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static HospitalResponse from(Hospital hospital) {
        return from(hospital,true);
    }

    public static HospitalResponse from(Hospital hospital,boolean staff) {
        return new HospitalResponse(
                hospital.getId(),
                staff && hospital.getAdminUser() != null ? hospital.getAdminUser().getId() : null,
                staff ? hospital.getRegistrationNumber() : null,
                hospital.getName(),
                hospital.getHospitalType(),
                hospital.getEmail(),
                hospital.getPhone(),
                hospital.getAddressLine(),
                hospital.getCity(),
                hospital.getState(),
                hospital.getPincode(),
                hospital.getTotalBeds(),
                hospital.getAvailableIcuBeds(),
                hospital.getEmergencyAvailable(),
                hospital.getIsVerified(),
                hospital.getIsActive(),
                hospital.getCreatedAt(),
                hospital.getUpdatedAt()
        );
    }
}

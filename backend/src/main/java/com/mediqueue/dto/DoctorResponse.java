package com.mediqueue.dto;

import com.mediqueue.entity.Doctor;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record DoctorResponse(
        Long id,
        Long userId,
        Long hospitalId,
        String medicalLicenseNo,
        String fullName,
        String specialization,
        String department,
        String qualification,
        Integer experienceYears,
        BigDecimal consultationFee,
        BigDecimal emergencyPriorityFee,
        Integer avgConsultationMins,
        Boolean isAvailable,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static DoctorResponse from(Doctor doctor) {
        return new DoctorResponse(
                doctor.getId(),
                doctor.getUser() != null ? doctor.getUser().getId() : null,
                doctor.getHospital() != null ? doctor.getHospital().getId() : null,
                doctor.getMedicalLicenseNo(),
                doctor.getFullName(),
                doctor.getSpecialization(),
                doctor.getDepartment(),
                doctor.getQualification(),
                doctor.getExperienceYears(),
                doctor.getConsultationFee(),
                doctor.getEmergencyPriorityFee(),
                doctor.getAvgConsultationMins(),
                doctor.getIsAvailable(),
                doctor.getCreatedAt(),
                doctor.getUpdatedAt()
        );
    }
}

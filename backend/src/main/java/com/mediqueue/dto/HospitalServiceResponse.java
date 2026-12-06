package com.mediqueue.dto;

import com.mediqueue.entity.HospitalService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record HospitalServiceResponse(
        Long id,
        Long hospitalId,
        String serviceName,
        String department,
        Boolean isAvailable,
        Integer availableSlots,
        BigDecimal baseFee,
        String operatingHours,
        OffsetDateTime updatedAt
) {
    public static HospitalServiceResponse from(HospitalService service) {
        return new HospitalServiceResponse(
                service.getId(),
                service.getHospital() != null ? service.getHospital().getId() : null,
                service.getServiceName(),
                service.getDepartment(),
                service.getIsAvailable(),
                service.getAvailableSlots(),
                service.getBaseFee(),
                service.getOperatingHours(),
                service.getUpdatedAt()
        );
    }
}

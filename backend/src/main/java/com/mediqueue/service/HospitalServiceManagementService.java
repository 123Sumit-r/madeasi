package com.mediqueue.service;

import com.mediqueue.entity.HospitalService;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface HospitalServiceManagementService {

    HospitalService createHospitalService(HospitalService hospitalService, Long hospitalId);

    HospitalService getServiceById(Long id);

    HospitalService getServiceByHospitalAndName(Long hospitalId, String serviceName);

    List<HospitalService> getAvailableServicesByHospital(Long hospitalId);

    Page<HospitalService> getServicesByHospital(Long hospitalId, Pageable pageable);

    Page<HospitalService> getAvailableServicesByDepartment(
            Long hospitalId,
            String department,
            Pageable pageable
    );

    HospitalService updateAvailabilityAndSlots(
            Long id,
            Boolean available,
            Integer availableSlots,
            BigDecimal baseFee
    );
}

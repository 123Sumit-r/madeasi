package com.mediqueue.service.impl;

import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.HospitalService;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.HospitalServiceRepository;
import com.mediqueue.service.HospitalServiceManagementService;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class HospitalServiceManagementServiceImpl implements HospitalServiceManagementService {

    private final HospitalServiceRepository hospitalServiceRepository;
    private final HospitalRepository hospitalRepository;

    public HospitalServiceManagementServiceImpl(
            HospitalServiceRepository hospitalServiceRepository,
            HospitalRepository hospitalRepository) {
        this.hospitalServiceRepository = hospitalServiceRepository;
        this.hospitalRepository = hospitalRepository;
    }

    @Override
    @Transactional
    public HospitalService createHospitalService(HospitalService hospitalService, Long hospitalId) {
        if (hospitalService == null || hospitalId == null) {
            throw new InvalidOperationException("HospitalService details and hospitalId are required");
        }
        if (hospitalService.getServiceName() == null || hospitalService.getServiceName().isBlank()) {
            throw new InvalidOperationException("Service name is required");
        }
        if (hospitalServiceRepository.existsByHospitalIdAndServiceNameIgnoreCase(
                hospitalId, hospitalService.getServiceName())) {
            throw new DuplicateResourceException(
                    "HospitalService", "serviceName", hospitalService.getServiceName());
        }

        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));
        hospitalService.setHospital(hospital);
        return hospitalServiceRepository.save(hospitalService);
    }

    @Override
    public HospitalService getServiceById(Long id) {
        return hospitalServiceRepository.findById(id)
                .filter(s -> Boolean.TRUE.equals(s.getHospital().getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("HospitalService", "id", id));
    }

    @Override
    public HospitalService getServiceByHospitalAndName(Long hospitalId, String serviceName) {
        requireActive(hospitalId);
        return hospitalServiceRepository.findByHospitalIdAndServiceNameIgnoreCase(hospitalId, serviceName)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "HospitalService", "serviceName", serviceName));
    }

    @Override
    public List<HospitalService> getAvailableServicesByHospital(Long hospitalId) {
        requireActive(hospitalId);
        return hospitalServiceRepository.findByHospitalIdAndIsAvailableTrueOrderByServiceNameAsc(hospitalId);
    }

    @Override
    public Page<HospitalService> getServicesByHospital(Long hospitalId, Pageable pageable) {
        requireActive(hospitalId);
        return hospitalServiceRepository.findByHospitalId(hospitalId, pageable);
    }

    @Override
    public Page<HospitalService> getAvailableServicesByDepartment(
            Long hospitalId,
            String department,
            Pageable pageable) {
        requireActive(hospitalId);
        return hospitalServiceRepository.findByHospitalIdAndDepartmentIgnoreCaseAndIsAvailableTrue(
                hospitalId, department, pageable);
    }

    private void requireActive(Long id) {
        hospitalRepository.findById(id).filter(Hospital::getIsActive)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital","id",id));
    }

    @Override
    @Transactional
    public HospitalService updateAvailabilityAndSlots(
            Long id,
            Boolean available,
            Integer availableSlots,
            BigDecimal baseFee) {
        if (availableSlots != null && availableSlots < 0) {
            throw new InvalidOperationException("Available slots cannot be negative");
        }
        if (baseFee != null && baseFee.compareTo(BigDecimal.ZERO) < 0) {
            throw new InvalidOperationException("Base fee cannot be negative");
        }

        HospitalService service = getServiceById(id);
        if (available != null) {
            service.setIsAvailable(available);
        }
        if (availableSlots != null) {
            service.setAvailableSlots(availableSlots);
        }
        if (baseFee != null) {
            service.setBaseFee(baseFee);
        }
        return hospitalServiceRepository.save(service);
    }
}

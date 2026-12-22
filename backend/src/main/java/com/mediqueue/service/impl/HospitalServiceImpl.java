package com.mediqueue.service.impl;

import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.HospitalService;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class HospitalServiceImpl implements HospitalService {

    private final HospitalRepository hospitalRepository;
    private final UserRepository userRepository;

    public HospitalServiceImpl(HospitalRepository hospitalRepository, UserRepository userRepository) {
        this.hospitalRepository = hospitalRepository;
        this.userRepository = userRepository;
    }

    @Override
    @Transactional
    public Hospital registerHospital(Hospital hospital, Long adminUserId) {
        if (hospital == null || hospital.getRegistrationNumber() == null
                || hospital.getRegistrationNumber().isBlank()) {
            throw new InvalidOperationException("Hospital registration number is required");
        }
        if (hospitalRepository.existsByRegistrationNumber(hospital.getRegistrationNumber())) {
            throw new DuplicateResourceException(
                    "Hospital", "registrationNumber", hospital.getRegistrationNumber());
        }
        if (adminUserId != null) {
            User adminUser = userRepository.findById(adminUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("User", "id", adminUserId));
            if (adminUser.getRole() != UserRole.HOSPITAL_ADMIN) {
                throw new InvalidOperationException("Account must have the HOSPITAL_ADMIN role");
            }
            hospital.setAdminUser(adminUser);
        }
        return hospitalRepository.save(hospital);
    }

    @Override
    public Hospital getHospitalById(Long id) {
        return hospitalRepository.findById(id)
                .filter(h -> Boolean.TRUE.equals(h.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", id));
    }

    @Override
    public Hospital getHospitalByRegistrationNumber(String registrationNumber) {
        return hospitalRepository.findByRegistrationNumber(registrationNumber)
                .filter(h -> Boolean.TRUE.equals(h.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Hospital", "registrationNumber", registrationNumber));
    }

    @Override
    public List<Hospital> getHospitalsByAdminUser(Long adminUserId) {
        return hospitalRepository.findByAdminUserId(adminUserId);
    }

    @Override
    public Page<Hospital> getHospitalsByCity(String city, Pageable pageable) {
        return hospitalRepository.findByCityIgnoreCaseAndIsActiveTrue(city, pageable);
    }

    @Override
    public Page<Hospital> getHospitalsByType(HospitalType hospitalType, Pageable pageable) {
        return hospitalRepository.findByHospitalTypeAndIsActiveTrue(hospitalType, pageable);
    }

    @Override
    public Page<Hospital> getEmergencyHospitals(Pageable pageable) {
        return hospitalRepository.findByEmergencyAvailableTrueAndIsActiveTrue(pageable);
    }

    @Override
    public Page<Hospital> searchActiveHospitalsByName(String name, Pageable pageable) {
        return hospitalRepository.findByNameContainingIgnoreCaseAndIsActiveTrue(name, pageable);
    }

    @Override
    @Transactional
    public Hospital updateBedCapacity(
            Long id,
            Integer totalBeds,
            Integer availableIcuBeds,
            Boolean emergencyAvailable) {
        if (totalBeds != null && totalBeds < 0) {
            throw new InvalidOperationException("Total beds cannot be negative");
        }
        if (availableIcuBeds != null && availableIcuBeds < 0) {
            throw new InvalidOperationException("Available ICU beds cannot be negative");
        }
        Hospital hospital = getHospitalById(id);
        if (totalBeds != null) {
            hospital.setTotalBeds(totalBeds);
        }
        if (availableIcuBeds != null) {
            hospital.setAvailableIcuBeds(availableIcuBeds);
        }
        if (emergencyAvailable != null) {
            hospital.setEmergencyAvailable(emergencyAvailable);
        }
        return hospitalRepository.save(hospital);
    }
}

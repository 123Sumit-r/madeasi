package com.mediqueue.service;

import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.enums.HospitalType;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface HospitalService {

    Hospital registerHospital(Hospital hospital, Long adminUserId);

    Hospital getHospitalById(Long id);

    Hospital getHospitalByRegistrationNumber(String registrationNumber);

    List<Hospital> getHospitalsByAdminUser(Long adminUserId);

    Page<Hospital> getHospitalsByCity(String city, Pageable pageable);

    Page<Hospital> getHospitalsByType(HospitalType hospitalType, Pageable pageable);

    Page<Hospital> getEmergencyHospitals(Pageable pageable);

    Page<Hospital> searchActiveHospitalsByName(String name, Pageable pageable);

    Hospital updateBedCapacity(
            Long id,
            Integer totalBeds,
            Integer availableIcuBeds,
            Boolean emergencyAvailable
    );
}

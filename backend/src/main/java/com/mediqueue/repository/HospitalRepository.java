package com.mediqueue.repository;

import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.enums.HospitalType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HospitalRepository extends JpaRepository<Hospital, Long> {

    Optional<Hospital> findByRegistrationNumber(String registrationNumber);

    boolean existsByRegistrationNumber(String registrationNumber);

    List<Hospital> findByAdminUserId(Long adminUserId);

    Page<Hospital> findByCityIgnoreCaseAndIsActiveTrue(String city, Pageable pageable);

    Page<Hospital> findByHospitalTypeAndIsActiveTrue(HospitalType hospitalType, Pageable pageable);

    Page<Hospital> findByEmergencyAvailableTrueAndIsActiveTrue(Pageable pageable);

    Page<Hospital> findByNameContainingIgnoreCaseAndIsActiveTrue(String name, Pageable pageable);
}

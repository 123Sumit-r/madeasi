package com.mediqueue.repository;

import com.mediqueue.entity.HospitalService;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HospitalServiceRepository extends JpaRepository<HospitalService, Long> {

    Optional<HospitalService> findByHospitalIdAndServiceNameIgnoreCase(
            Long hospitalId,
            String serviceName
    );

    boolean existsByHospitalIdAndServiceNameIgnoreCase(Long hospitalId, String serviceName);

    List<HospitalService> findByHospitalIdAndIsAvailableTrueOrderByServiceNameAsc(Long hospitalId);

    Page<HospitalService> findByHospitalId(Long hospitalId, Pageable pageable);

    Page<HospitalService> findByHospitalIdAndDepartmentIgnoreCaseAndIsAvailableTrue(
            Long hospitalId,
            String department,
            Pageable pageable
    );
}

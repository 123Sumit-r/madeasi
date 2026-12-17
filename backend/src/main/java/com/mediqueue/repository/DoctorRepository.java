package com.mediqueue.repository;

import com.mediqueue.entity.Doctor;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {

    Optional<Doctor> findByUserId(Long userId);

    boolean existsByIdAndHospitalIdAndUserEmailIgnoreCase(Long id, Long hospitalId, String email);

    Optional<Doctor> findByMedicalLicenseNo(String medicalLicenseNo);

    boolean existsByMedicalLicenseNo(String medicalLicenseNo);

    Page<Doctor> findByHospitalId(Long hospitalId, Pageable pageable);

    List<Doctor> findByHospitalIdAndIsAvailableTrueOrderByFullNameAsc(Long hospitalId);

    Page<Doctor> findByHospitalIdAndDepartmentIgnoreCaseAndIsAvailableTrue(
            Long hospitalId,
            String department,
            Pageable pageable
    );

    Page<Doctor> findBySpecializationContainingIgnoreCaseAndIsAvailableTrue(
            String specialization,
            Pageable pageable
    );
}

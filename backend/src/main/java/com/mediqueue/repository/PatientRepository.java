package com.mediqueue.repository;

import com.mediqueue.entity.Patient;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PatientRepository extends JpaRepository<Patient, Long> {

    Optional<Patient> findByMadeasiHealthId(String madeasiHealthId);

    boolean existsByMadeasiHealthId(String madeasiHealthId);

    Optional<Patient> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    Page<Patient> findByFullNameContainingIgnoreCase(String fullName, Pageable pageable);
}

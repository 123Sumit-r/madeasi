package com.mediqueue.repository;

import com.mediqueue.entity.Doctor;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {

    Optional<Doctor> findFirstByUserIdOrderById(Long userId);

    default Optional<Doctor> findByUserId(Long userId) {
        return findFirstByUserIdOrderById(userId);
    }

    boolean existsByIdAndHospitalIdAndUserEmailIgnoreCase(Long id, Long hospitalId, String email);

    Optional<Doctor> findFirstByMedicalLicenseNoOrderById(String medicalLicenseNo);
    default Optional<Doctor> findByMedicalLicenseNo(String number) {
        return findFirstByMedicalLicenseNoOrderById(number);
    }

    boolean existsByMedicalLicenseNo(String medicalLicenseNo);

    @org.springframework.data.jpa.repository.Query(nativeQuery=true,value="""
            select d.* from doctors d join operational_doctors o on o.id=d.id
            where d.hospital_id=coalesce(:hospital,d.hospital_id)
            and lower(d.department)=lower(coalesce(:department,d.department))
            and strpos(lower(d.specialization),lower(coalesce(:specialty,'')))>0
            and (not :available or d.is_available) order by d.full_name
            """)
    Page<Doctor> directory(Long hospital,String department,String specialty,boolean available,Pageable pageable);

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

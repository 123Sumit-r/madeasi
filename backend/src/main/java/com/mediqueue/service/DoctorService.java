package com.mediqueue.service;

import com.mediqueue.entity.Doctor;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface DoctorService {

    Doctor registerDoctor(Doctor doctor, Long userId, Long hospitalId);

    Doctor getDoctorById(Long id);

    Doctor getDoctorByUserId(Long userId);

    Doctor getDoctorByMedicalLicenseNo(String medicalLicenseNo);

    Page<Doctor> getDoctorsByHospital(Long hospitalId, Pageable pageable);

    List<Doctor> getAvailableDoctorsByHospital(Long hospitalId);

    Page<Doctor> getAvailableDoctorsByHospitalAndDepartment(
            Long hospitalId,
            String department,
            Pageable pageable
    );

    Page<Doctor> searchAvailableDoctorsBySpecialization(String specialization, Pageable pageable);

    Doctor updateAvailability(Long id, boolean available);
}

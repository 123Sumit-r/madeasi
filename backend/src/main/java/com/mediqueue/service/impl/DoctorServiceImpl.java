package com.mediqueue.service.impl;

import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.DoctorService;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class DoctorServiceImpl implements DoctorService {
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.mediqueue.service.LiveUpdates live;

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private com.mediqueue.security.DoctorScope scope;

    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final HospitalRepository hospitalRepository;

    public DoctorServiceImpl(
            DoctorRepository doctorRepository,
            UserRepository userRepository,
            HospitalRepository hospitalRepository) {
        this.doctorRepository = doctorRepository;
        this.userRepository = userRepository;
        this.hospitalRepository = hospitalRepository;
    }

    @Override
    @Transactional
    public Doctor registerDoctor(Doctor doctor, Long userId, Long hospitalId) {
        if (doctor == null || userId == null || hospitalId == null) {
            throw new InvalidOperationException("Doctor details, userId, and hospitalId are required");
        }
        if (doctor.getMedicalLicenseNo() == null || doctor.getMedicalLicenseNo().isBlank()) {
            throw new InvalidOperationException("Medical license number is required");
        }
        if (doctorRepository.existsByMedicalLicenseNo(doctor.getMedicalLicenseNo())) {
            throw new DuplicateResourceException(
                    "Doctor", "medicalLicenseNo", doctor.getMedicalLicenseNo());
        }
        if (doctorRepository.findByUserId(userId).isPresent()) {
            throw new DuplicateResourceException("Doctor", "userId", userId);
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));
        if (user.getRole() != UserRole.DOCTOR) {
            throw new InvalidOperationException("Account must have the DOCTOR role");
        }
        doctor.setUser(user);
        doctor.setHospital(hospital);
        return doctorRepository.save(doctor);
    }

    @Override
    public Doctor getDoctorById(Long id) {
        return doctorRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", id));
    }

    @Override
    public Doctor getDoctorByUserId(Long userId) {
        return (scope==null ? doctorRepository.findByUserId(userId) : scope.selected(userId))
                .orElseThrow(() -> new ResourceNotFoundException("Doctor", "userId", userId));
    }

    @Override
    public Doctor getDoctorByMedicalLicenseNo(String medicalLicenseNo) {
        return doctorRepository.findByMedicalLicenseNo(medicalLicenseNo)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Doctor", "medicalLicenseNo", medicalLicenseNo));
    }

    @Override
    public Page<Doctor> getDoctorsByHospital(Long hospitalId, Pageable pageable) {
        if (scope!=null) return doctorRepository.directory(hospitalId,null,null,false,pageable);
        return doctorRepository.findByHospitalId(hospitalId, pageable);
    }

    @Override
    public List<Doctor> getAvailableDoctorsByHospital(Long hospitalId) {
        if (scope!=null) return doctorRepository.directory(hospitalId,null,null,true,Pageable.unpaged()).getContent();
        return doctorRepository.findByHospitalIdAndIsAvailableTrueOrderByFullNameAsc(hospitalId);
    }

    @Override
    public Page<Doctor> getAvailableDoctorsByHospitalAndDepartment(
            Long hospitalId,
            String department,
            Pageable pageable) {
        if (scope!=null) return doctorRepository.directory(hospitalId,department,null,true,pageable);
        return doctorRepository.findByHospitalIdAndDepartmentIgnoreCaseAndIsAvailableTrue(
                hospitalId, department, pageable);
    }

    @Override
    public Page<Doctor> searchAvailableDoctorsBySpecialization(
            String specialization,
            Pageable pageable) {
        if (scope!=null) return doctorRepository.directory(null,null,specialization,true,pageable);
        return doctorRepository.findBySpecializationContainingIgnoreCaseAndIsAvailableTrue(
                specialization, pageable);
    }

    @Override
    @Transactional
    public Doctor updateAvailability(Long id, boolean available) {
        if (live != null) live.doctor(id, null, true);
        Doctor doctor = getDoctorById(id);
        doctor.setIsAvailable(available);
        return doctorRepository.save(doctor);
    }
}

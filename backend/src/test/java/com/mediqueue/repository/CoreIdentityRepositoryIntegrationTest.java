package com.mediqueue.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.HospitalService;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.entity.enums.UserRole;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class CoreIdentityRepositoryIntegrationTest {

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private HospitalRepository hospitalRepository;

    @Autowired
    private PatientRepository patientRepository;

    @Autowired
    private DoctorRepository doctorRepository;

    @Autowired
    private HospitalServiceRepository hospitalServiceRepository;

    private User buildUser(String email, String phone, UserRole role) {
        User user = new User();
        user.setEmail(email);
        user.setPhone(phone);
        user.setPasswordHash("hashed_secret_placeholder");
        user.setRole(role);
        user.setIsActive(true);
        user.setIsVerified(true);
        return user;
    }

    private Hospital buildHospital(User adminUser, String regNo, String name, String city) {
        Hospital hospital = new Hospital();
        hospital.setAdminUser(adminUser);
        hospital.setRegistrationNumber(regNo);
        hospital.setName(name);
        hospital.setHospitalType(HospitalType.MULTI_SPECIALTY);
        hospital.setEmail("contact@" + regNo.toLowerCase() + ".org");
        hospital.setPhone("+911122334455");
        hospital.setAddressLine("10 Health Avenue");
        hospital.setCity(city);
        hospital.setState("Delhi");
        hospital.setPincode("110001");
        hospital.setTotalBeds(200);
        hospital.setAvailableIcuBeds(25);
        hospital.setEmergencyAvailable(true);
        hospital.setIsVerified(true);
        hospital.setIsActive(true);
        return hospital;
    }

    @Test
    void userRepositoryCrudFilterAndUniqueChecks() {
        User saved = userRepository.saveAndFlush(
                buildUser("test.user1@madeasi.local", "+919000000001", UserRole.PATIENT)
        );
        assertThat(saved.getId()).isNotNull();

        assertThat(userRepository.findById(saved.getId())).isPresent();
        assertThat(userRepository.findByEmailIgnoreCase("TEST.USER1@MADEASI.LOCAL")).isPresent();
        assertThat(userRepository.findByPhone("+919000000001")).isPresent();
        assertThat(userRepository.existsByEmailIgnoreCase("test.user1@madeasi.local")).isTrue();
        assertThat(userRepository.existsByPhone("+919000000001")).isTrue();

        // Previous integration runs can leave more than a page of synthetic patients.
        Page<User> patients = userRepository.findByRoleAndIsActiveTrue(UserRole.PATIENT,
                PageRequest.of(0, 10, Sort.by("id").descending()));
        assertThat(patients.getContent()).extracting(User::getEmail).contains("test.user1@madeasi.local");

        saved.setIsVerified(false);
        userRepository.saveAndFlush(saved);
        entityManager.clear();
        assertThat(userRepository.findById(saved.getId())).get()
                .extracting(User::getIsVerified).isEqualTo(false);

        userRepository.delete(saved);
        userRepository.flush();
        assertThat(userRepository.findById(saved.getId())).isEmpty();
    }

    @Test
    void hospitalAndHospitalServiceCrudSortingAndFiltering() {
        User admin = userRepository.saveAndFlush(
                buildUser("admin.hosp@madeasi.local", "+919000000002", UserRole.HOSPITAL_ADMIN)
        );
        Hospital hospital = hospitalRepository.saveAndFlush(
                buildHospital(admin, "REG-TEST-HOSP-01", "Apex Test Hospital", "New Delhi")
        );

        assertThat(hospitalRepository.findByRegistrationNumber("REG-TEST-HOSP-01")).isPresent();
        assertThat(hospitalRepository.existsByRegistrationNumber("REG-TEST-HOSP-01")).isTrue();
        assertThat(hospitalRepository.findByAdminUserId(admin.getId())).hasSize(1);
        assertThat(hospitalRepository.findByCityIgnoreCaseAndIsActiveTrue("new delhi", PageRequest.of(0, 10, Sort.by("id").descending()))
                .getContent()).extracting(Hospital::getRegistrationNumber).contains("REG-TEST-HOSP-01");
        assertThat(hospitalRepository.findByEmergencyAvailableTrueAndIsActiveTrue(PageRequest.of(0, 10, Sort.by("id").descending()))
                .getContent()).extracting(Hospital::getId).contains(hospital.getId());

        HospitalService serviceB = new HospitalService();
        serviceB.setHospital(hospital);
        serviceB.setServiceName("X-Ray Digital");
        serviceB.setDepartment("Radiology");
        serviceB.setAvailableSlots(12);
        serviceB.setBaseFee(new BigDecimal("450.00"));
        hospitalServiceRepository.saveAndFlush(serviceB);

        HospitalService serviceA = new HospitalService();
        serviceA.setHospital(hospital);
        serviceA.setServiceName("Cardiology Echo");
        serviceA.setDepartment("Cardiology");
        serviceA.setAvailableSlots(5);
        serviceA.setBaseFee(new BigDecimal("1200.00"));
        hospitalServiceRepository.saveAndFlush(serviceA);

        List<HospitalService> orderedServices =
                hospitalServiceRepository.findByHospitalIdAndIsAvailableTrueOrderByServiceNameAsc(hospital.getId());
        assertThat(orderedServices).extracting(HospitalService::getServiceName)
                .containsExactly("Cardiology Echo", "X-Ray Digital");
        assertThat(hospitalServiceRepository.findByHospitalIdAndServiceNameIgnoreCase(
                hospital.getId(), "cardiology echo")).isPresent();
        assertThat(hospitalServiceRepository.existsByHospitalIdAndServiceNameIgnoreCase(
                hospital.getId(), "x-ray digital")).isTrue();

        serviceA.setAvailableSlots(4);
        hospitalServiceRepository.saveAndFlush(serviceA);
        entityManager.clear();
        assertThat(hospitalServiceRepository.findById(serviceA.getId())).get()
                .extracting(HospitalService::getAvailableSlots).isEqualTo(4);

        hospitalServiceRepository.delete(serviceB);
        hospitalServiceRepository.flush();
        assertThat(hospitalServiceRepository.findById(serviceB.getId())).isEmpty();
    }

    @Test
    void patientAndDoctorCrudAndRelationships() {
        User patientUser = userRepository.saveAndFlush(
                buildUser("pat1@madeasi.local", "+919000000003", UserRole.PATIENT)
        );
        Patient patient = new Patient();
        patient.setUser(patientUser);
        patient.setMadeasiHealthId("MID-TEST-2026-0001");
        patient.setFullName("Aarav Mehta");
        patient.setDateOfBirth(LocalDate.of(1998, 5, 15));
        patient.setGender(Gender.MALE);
        patient.setBloodGroup(BloodGroup.O_POSITIVE);
        patient.setAddress("12 MG Road");
        Patient savedPatient = patientRepository.saveAndFlush(patient);

        entityManager.clear();
        assertThat(patientRepository.findByMadeasiHealthId("MID-TEST-2026-0001")).isPresent();
        assertThat(patientRepository.existsByMadeasiHealthId("MID-TEST-2026-0001")).isTrue();
        assertThat(patientRepository.findByUserId(patientUser.getId())).isPresent();
        assertThat(patientRepository.findByMadeasiHealthId("MID-TEST-2026-0001")).get()
                .extracting(Patient::getBloodGroup).isEqualTo(BloodGroup.O_POSITIVE);

        User doctorUser = userRepository.saveAndFlush(
                buildUser("doc1@madeasi.local", "+919000000004", UserRole.DOCTOR)
        );
        Hospital hospital = hospitalRepository.saveAndFlush(
                buildHospital(null, "REG-TEST-HOSP-02", "Metro Care Hospital", "Pune")
        );

        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser);
        doctor.setHospital(hospital);
        doctor.setMedicalLicenseNo("MCI-TEST-9001");
        doctor.setFullName("Dr. Kavita Rao");
        doctor.setSpecialization("Cardiology");
        doctor.setDepartment("Cardiology");
        doctor.setQualification("MD, DM Cardiology");
        doctor.setExperienceYears(9);
        doctor.setConsultationFee(new BigDecimal("700.00"));
        doctor.setEmergencyPriorityFee(new BigDecimal("1200.00"));
        doctor.setAvgConsultationMins(15);
        Doctor savedDoctor = doctorRepository.saveAndFlush(doctor);

        assertThat(doctorRepository.findByMedicalLicenseNo("MCI-TEST-9001")).isPresent();
        assertThat(doctorRepository.existsByMedicalLicenseNo("MCI-TEST-9001")).isTrue();
        assertThat(doctorRepository.findByUserId(doctorUser.getId())).isPresent();
        assertThat(doctorRepository.findByHospitalIdAndIsAvailableTrueOrderByFullNameAsc(hospital.getId()))
                .extracting(Doctor::getMedicalLicenseNo).containsExactly("MCI-TEST-9001");
        assertThat(doctorRepository.findByHospitalIdAndDepartmentIgnoreCaseAndIsAvailableTrue(
                hospital.getId(), "cardiology", PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);

        savedDoctor.setConsultationFee(new BigDecimal("750.00"));
        doctorRepository.saveAndFlush(savedDoctor);
        entityManager.clear();
        assertThat(doctorRepository.findById(savedDoctor.getId())).get()
                .extracting(Doctor::getConsultationFee).isEqualTo(new BigDecimal("750.00"));

        patientRepository.deleteById(savedPatient.getId());
        patientRepository.flush();
        assertThat(patientRepository.findById(savedPatient.getId())).isEmpty();
    }
}

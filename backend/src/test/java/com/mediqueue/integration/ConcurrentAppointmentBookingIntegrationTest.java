package com.mediqueue.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.AppointmentService;
import jakarta.persistence.EntityManager;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** Verifies that the PostgreSQL partial unique index rejects a racing active-slot insert. */
@SpringBootTest
class ConcurrentAppointmentBookingIntegrationTest {

    @Autowired private AppointmentService appointmentService;
    @Autowired private AppointmentRepository appointmentRepository;
    @Autowired private PatientRepository patientRepository;
    @Autowired private DoctorRepository doctorRepository;
    @Autowired private HospitalRepository hospitalRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private EntityManager entityManager;

    private final List<Long> appointmentIds = new java.util.ArrayList<>();
    private final List<Long> patientIds = new java.util.ArrayList<>();
    private final List<Long> doctorIds = new java.util.ArrayList<>();
    private final List<Long> hospitalIds = new java.util.ArrayList<>();
    private final List<Long> userIds = new java.util.ArrayList<>();

    @AfterEach
    void cleanUp() {
        appointmentIds.forEach(appointmentRepository::deleteById);
        appointmentRepository.flush();
        doctorIds.forEach(doctorRepository::deleteById);
        patientIds.forEach(patientRepository::deleteById);
        hospitalIds.forEach(hospitalRepository::deleteById);
        userIds.forEach(userRepository::deleteById);
        userRepository.flush();
    }

    @Test
    void concurrentActiveSlotBookingsLeaveExactlyOnePersistedAppointment() throws Exception {
        Boolean activeSlotIndexExists = (Boolean) entityManager.createNativeQuery("""
                SELECT EXISTS (
                    SELECT 1 FROM pg_indexes
                    WHERE schemaname = 'public'
                      AND tablename = 'appointments'
                      AND indexname = 'uq_active_doctor_appointment_slot'
                )
                """).getSingleResult();
        assertThat(activeSlotIndexExists).isTrue();

        Fixture fixture = createFixture();
        LocalDate date = LocalDate.now().plusDays(14);
        LocalTime slot = LocalTime.of(11, 0);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Boolean> first = executor.submit(bookAtSameSlot(
                    fixture.firstPatient(), fixture.doctor(), fixture.hospital(), date, slot, 1, ready, start));
            Future<Boolean> second = executor.submit(bookAtSameSlot(
                    fixture.secondPatient(), fixture.doctor(), fixture.hospital(), date, slot, 2, ready, start));

            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();

            assertThat(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(true, false);
        } finally {
            executor.shutdownNow();
        }

        List<Appointment> persisted = appointmentRepository
                .findByHospitalIdAndDoctorIdAndAppointmentDateOrderBySlotTimeAsc(
                        fixture.hospital().getId(), fixture.doctor().getId(), date)
                .stream()
                .filter(appointment -> slot.equals(appointment.getSlotTime()))
                .toList();
        assertThat(persisted).hasSize(1);
    }

    private Callable<Boolean> bookAtSameSlot(
            Patient patient,
            Doctor doctor,
            Hospital hospital,
            LocalDate date,
            LocalTime slot,
            int token,
            CountDownLatch ready,
            CountDownLatch start) {
        return () -> {
            ready.countDown();
            if (!start.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Concurrent booking test did not start");
            }
            Appointment appointment = new Appointment();
            appointment.setAppointmentDate(date);
            appointment.setSlotTime(slot);
            appointment.setTokenNumber(token);
            try {
                Appointment saved = appointmentService.createAppointment(
                        appointment, patient.getId(), doctor.getId(), hospital.getId());
                synchronized (appointmentIds) {
                    appointmentIds.add(saved.getId());
                }
                return true;
            } catch (RuntimeException expectedConflict) {
                return false;
            }
        };
    }

    private Fixture createFixture() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        Hospital hospital = new Hospital();
        hospital.setRegistrationNumber("CONC-HOSP-" + suffix);
        hospital.setName("Concurrent Booking Hospital");
        hospital.setHospitalType(HospitalType.CLINIC);
        hospital.setPhone("+9111" + suffix.replaceAll("[a-f]", "1"));
        hospital.setAddressLine("1 Concurrency Way");
        hospital.setCity("Bengaluru");
        hospital.setState("Karnataka");
        hospital.setPincode("560001");
        hospital = hospitalRepository.saveAndFlush(hospital);
        hospitalIds.add(hospital.getId());

        User doctorUser = createUser("concurrent.doctor." + suffix + "@example.test", "+9181" + suffix.replaceAll("[a-f]", "2"), UserRole.DOCTOR);
        Doctor doctor = new Doctor();
        doctor.setUser(doctorUser);
        doctor.setHospital(hospital);
        doctor.setMedicalLicenseNo("CONC-LIC-" + suffix);
        doctor.setFullName("Dr Concurrent");
        doctor.setSpecialization("General Medicine");
        doctor.setDepartment("OPD");
        doctor.setQualification("MBBS");
        doctor = doctorRepository.saveAndFlush(doctor);
        doctorIds.add(doctor.getId());

        Patient first = createPatient("one", suffix);
        Patient second = createPatient("two", suffix);
        return new Fixture(first, second, doctor, hospital);
    }

    private User createUser(String email, String phone, UserRole role) {
        User user = new User();
        user.setEmail(email);
        user.setPhone(phone);
        user.setPasswordHash("verification-only-hash");
        user.setRole(role);
        user.setIsActive(true);
        User saved = userRepository.saveAndFlush(user);
        userIds.add(saved.getId());
        return saved;
    }

    private Patient createPatient(String discriminator, String suffix) {
        User user = createUser(
                "concurrent.patient." + discriminator + "." + suffix + "@example.test",
                (discriminator.equals("one") ? "+9171" : "+9172") + suffix.replaceAll("[a-f]", "3"),
                UserRole.PATIENT);
        Patient patient = new Patient();
        patient.setUser(user);
        patient.setMadeasiHealthId("CONC-" + discriminator.toUpperCase() + "-" + suffix);
        patient.setFullName("Concurrent Patient " + discriminator);
        patient.setDateOfBirth(LocalDate.of(1990, 1, 1));
        patient.setGender(Gender.OTHER);
        Patient saved = patientRepository.saveAndFlush(patient);
        patientIds.add(saved.getId());
        return saved;
    }

    private record Fixture(Patient firstPatient, Patient secondPatient, Doctor doctor, Hospital hospital) {}
}

package com.mediqueue.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Feedback;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.entity.enums.PaymentCategory;
import com.mediqueue.entity.enums.PaymentMethod;
import com.mediqueue.entity.enums.PaymentStatus;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import com.mediqueue.entity.enums.UserRole;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.data.domain.PageRequest;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class ClinicalQueueRepositoryIntegrationTest {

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
    private AppointmentRepository appointmentRepository;

    @Autowired
    private HealthRecordRepository healthRecordRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private DiagnosticReportRepository diagnosticReportRepository;

    @Autowired
    private FeedbackRepository feedbackRepository;

    private record Fixture(Patient patient, Doctor doctor, Hospital hospital) {}

    private Fixture createBaseFixture() {
        User patUser = new User();
        patUser.setEmail("clinic.pat@madeasi.local");
        patUser.setPhone("+919111000001");
        patUser.setPasswordHash("hash");
        patUser.setRole(UserRole.PATIENT);
        userRepository.saveAndFlush(patUser);

        Patient patient = new Patient();
        patient.setUser(patUser);
        patient.setMadeasiHealthId("MID-TEST-CLINIC-01");
        patient.setFullName("Neha Verma");
        patient.setDateOfBirth(LocalDate.of(1995, 3, 20));
        patient.setGender(Gender.FEMALE);
        patient.setBloodGroup(BloodGroup.A_POSITIVE);
        patientRepository.saveAndFlush(patient);

        Hospital hospital = new Hospital();
        hospital.setRegistrationNumber("REG-TEST-CLINIC-01");
        hospital.setName("City General Hospital");
        hospital.setHospitalType(HospitalType.PRIVATE);
        hospital.setPhone("+911122000001");
        hospital.setAddressLine("45 Care Street");
        hospital.setCity("Bengaluru");
        hospital.setState("Karnataka");
        hospital.setPincode("560001");
        hospitalRepository.saveAndFlush(hospital);

        User docUser = new User();
        docUser.setEmail("clinic.doc@madeasi.local");
        docUser.setPhone("+919111000002");
        docUser.setPasswordHash("hash");
        docUser.setRole(UserRole.DOCTOR);
        userRepository.saveAndFlush(docUser);

        Doctor doctor = new Doctor();
        doctor.setUser(docUser);
        doctor.setHospital(hospital);
        doctor.setMedicalLicenseNo("MCI-TEST-CLINIC-01");
        doctor.setFullName("Dr. Arjun Nair");
        doctor.setSpecialization("General Medicine");
        doctor.setDepartment("OPD");
        doctor.setQualification("MBBS, MD");
        doctorRepository.saveAndFlush(doctor);

        return new Fixture(patient, doctor, hospital);
    }

    @Test
    void appointmentQueueOrderingFilteringAndCrud() {
        Fixture f = createBaseFixture();
        LocalDate visitDate = LocalDate.of(2026, 12, 10);

        Appointment regularToken1 = new Appointment();
        regularToken1.setPatient(f.patient());
        regularToken1.setDoctor(f.doctor());
        regularToken1.setHospital(f.hospital());
        regularToken1.setAppointmentDate(visitDate);
        regularToken1.setSlotTime(LocalTime.of(10, 0));
        regularToken1.setTokenNumber(1);
        regularToken1.setAppointmentType(AppointmentType.REGULAR_OPD);
        regularToken1.setPriorityLevel((short) 3);
        regularToken1.setStatus(AppointmentStatus.WAITING);
        appointmentRepository.saveAndFlush(regularToken1);

        Appointment emergencyToken2 = new Appointment();
        emergencyToken2.setPatient(f.patient());
        emergencyToken2.setDoctor(f.doctor());
        emergencyToken2.setHospital(f.hospital());
        emergencyToken2.setAppointmentDate(visitDate);
        emergencyToken2.setSlotTime(LocalTime.of(10, 15));
        emergencyToken2.setTokenNumber(2);
        emergencyToken2.setAppointmentType(AppointmentType.EMERGENCY_PRIORITY);
        emergencyToken2.setIsEmergencyPriority(true);
        emergencyToken2.setPriorityLevel((short) 1);
        emergencyToken2.setStatus(AppointmentStatus.WAITING);
        appointmentRepository.saveAndFlush(emergencyToken2);

        List<Appointment> queue = appointmentRepository
                .findByHospitalIdAndDoctorIdAndAppointmentDateAndStatusInOrderByPriorityLevelAscTokenNumberAsc(
                        f.hospital().getId(),
                        f.doctor().getId(),
                        visitDate,
                        List.of(AppointmentStatus.WAITING, AppointmentStatus.IN_CONSULTATION)
                );
        assertThat(queue).extracting(Appointment::getTokenNumber).containsExactly(2, 1);

        assertThat(appointmentRepository.findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                f.hospital().getId(), f.doctor().getId(), visitDate)).get()
                .extracting(Appointment::getTokenNumber).isEqualTo(2);
        assertThat(appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndTokenNumber(
                f.hospital().getId(), f.doctor().getId(), visitDate, 1)).isTrue();
        assertThat(appointmentRepository.countByHospitalIdAndDoctorIdAndAppointmentDateAndStatus(
                f.hospital().getId(), f.doctor().getId(), visitDate, AppointmentStatus.WAITING)).isEqualTo(2L);

        emergencyToken2.setStatus(AppointmentStatus.COMPLETED);
        emergencyToken2.setCompletedAt(OffsetDateTime.now());
        appointmentRepository.saveAndFlush(emergencyToken2);
        entityManager.clear();
        assertThat(appointmentRepository.findById(emergencyToken2.getId())).get()
                .extracting(Appointment::getStatus).isEqualTo(AppointmentStatus.COMPLETED);

        appointmentRepository.delete(regularToken1);
        appointmentRepository.flush();
        assertThat(appointmentRepository.findById(regularToken1.getId())).isEmpty();
    }

    @Test
    void healthRecordPaymentDiagnosticReportAndFeedbackCrud() {
        Fixture f = createBaseFixture();

        Appointment appt = new Appointment();
        appt.setPatient(f.patient());
        appt.setDoctor(f.doctor());
        appt.setHospital(f.hospital());
        appt.setAppointmentDate(LocalDate.of(2026, 12, 11));
        appt.setTokenNumber(1);
        appointmentRepository.saveAndFlush(appt);

        HealthRecord record = new HealthRecord();
        record.setPatient(f.patient());
        record.setDoctor(f.doctor());
        record.setHospital(f.hospital());
        record.setAppointment(appt);
        record.setRecordCode("REC-TEST-2026-01");
        record.setDiagnosis("Seasonal Viral Fever");
        record.setClinicalNotes("Hydration and rest advised");
        record.setPrescriptionJson(Map.of("medicine", "Paracetamol 500mg", "days", 3));
        record.setVitalsJson(Map.of("bp", "120/80", "tempF", 100.4));
        HealthRecord savedRecord = healthRecordRepository.saveAndFlush(record);

        entityManager.clear();
        assertThat(healthRecordRepository.findByRecordCode("REC-TEST-2026-01")).isPresent();
        assertThat(healthRecordRepository.findByAppointmentId(appt.getId())).isPresent();
        assertThat(healthRecordRepository.findByPatientIdOrderByVisitDateDesc(
                f.patient().getId(), PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
        assertThat(healthRecordRepository.findById(savedRecord.getId())).get()
                .extracting(r -> r.getPrescriptionJson().get("medicine")).isEqualTo("Paracetamol 500mg");

        Payment payment = new Payment();
        payment.setAppointment(appt);
        payment.setPatient(f.patient());
        payment.setHospital(f.hospital());
        payment.setPaymentReference("PAY-TEST-2026-01");
        payment.setGatewayOrderId("order_test_001");
        payment.setPaymentCategory(PaymentCategory.EMERGENCY_PRIORITY_FEE);
        payment.setAmount(new BigDecimal("1000.00"));
        payment.setPaymentMethod(PaymentMethod.UPI);
        payment.setStatus(PaymentStatus.SUCCESS);
        payment.setPaidAt(OffsetDateTime.now());
        Payment savedPayment = paymentRepository.saveAndFlush(payment);

        assertThat(paymentRepository.findByPaymentReference("PAY-TEST-2026-01")).isPresent();
        assertThat(paymentRepository.findByGatewayOrderId("order_test_001")).isPresent();
        assertThat(paymentRepository.findByPatientIdAndStatusOrderByCreatedAtDesc(
                f.patient().getId(), PaymentStatus.SUCCESS, PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);

        DiagnosticReport report = new DiagnosticReport();
        report.setPatient(f.patient());
        report.setHospital(f.hospital());
        report.setOrderedByDoctor(f.doctor());
        report.setAppointment(appt);
        report.setHealthRecord(savedRecord);
        report.setReportCode("REP-TEST-2026-01");
        report.setTestName("Complete Blood Count");
        report.setTestCategory("Hematology");
        report.setSourceType(ReportSourceType.API_INTEGRATION);
        report.setExternalLabName("Diagnostics API Partner");
        report.setExternalApiRef("EXT-LAB-991");
        report.setReportStatus(ReportStatus.COMPLETED);
        report.setStructuredResultJson(Map.of("hemoglobin", "13.8 g/dL"));
        DiagnosticReport savedReport = diagnosticReportRepository.saveAndFlush(report);

        assertThat(diagnosticReportRepository.findByReportCode("REP-TEST-2026-01")).isPresent();
        assertThat(diagnosticReportRepository.findByExternalApiRef("EXT-LAB-991")).isPresent();
        assertThat(diagnosticReportRepository.findByOrderedByDoctorIdOrderByCreatedAtDesc(
                f.doctor().getId(), PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);
        assertThat(diagnosticReportRepository.findByHealthRecordId(savedRecord.getId())).hasSize(1);

        Feedback feedback = new Feedback();
        feedback.setPatient(f.patient());
        feedback.setHospital(f.hospital());
        feedback.setDoctor(f.doctor());
        feedback.setAppointment(appt);
        feedback.setRating((short) 5);
        feedback.setWaitTimeRating((short) 4);
        feedback.setComments("Fast and smooth queue experience");
        Feedback savedFeedback = feedbackRepository.saveAndFlush(feedback);

        assertThat(feedbackRepository.findByAppointmentId(appt.getId())).isPresent();
        assertThat(feedbackRepository.existsByAppointmentId(appt.getId())).isTrue();
        assertThat(feedbackRepository.findByHospitalIdOrderByCreatedAtDesc(
                f.hospital().getId(), PageRequest.of(0, 10)).getTotalElements()).isEqualTo(1);

        feedbackRepository.delete(savedFeedback);
        diagnosticReportRepository.delete(savedReport);
        paymentRepository.delete(savedPayment);
        healthRecordRepository.delete(savedRecord);
        feedbackRepository.flush();
        assertThat(feedbackRepository.findById(savedFeedback.getId())).isEmpty();
    }
}

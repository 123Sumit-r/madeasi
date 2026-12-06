package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DiagnosticReportRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HealthRecordRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.DiagnosticReportService;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class DiagnosticReportServiceImpl implements DiagnosticReportService {

    private final DiagnosticReportRepository diagnosticReportRepository;
    private final PatientRepository patientRepository;
    private final HospitalRepository hospitalRepository;
    private final DoctorRepository doctorRepository;
    private final AppointmentRepository appointmentRepository;
    private final HealthRecordRepository healthRecordRepository;

    public DiagnosticReportServiceImpl(
            DiagnosticReportRepository diagnosticReportRepository,
            PatientRepository patientRepository,
            HospitalRepository hospitalRepository,
            DoctorRepository doctorRepository,
            AppointmentRepository appointmentRepository,
            HealthRecordRepository healthRecordRepository) {
        this.diagnosticReportRepository = diagnosticReportRepository;
        this.patientRepository = patientRepository;
        this.hospitalRepository = hospitalRepository;
        this.doctorRepository = doctorRepository;
        this.appointmentRepository = appointmentRepository;
        this.healthRecordRepository = healthRecordRepository;
    }

    @Override
    @Transactional
    public DiagnosticReport createReport(
            DiagnosticReport report,
            Long patientId,
            Long hospitalId,
            Long doctorId,
            Long appointmentId,
            Long healthRecordId) {
        if (report == null || patientId == null || hospitalId == null) {
            throw new InvalidOperationException("Report details, patientId, and hospitalId are required");
        }
        if (report.getReportCode() == null || report.getReportCode().isBlank()) {
            throw new InvalidOperationException("Report code is required");
        }
        if (diagnosticReportRepository.existsByReportCode(report.getReportCode())) {
            throw new DuplicateResourceException(
                    "DiagnosticReport", "reportCode", report.getReportCode());
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));

        if (doctorId != null) {
            Doctor doctor = doctorRepository.findById(doctorId)
                    .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", doctorId));
            report.setOrderedByDoctor(doctor);
        }
        if (appointmentId != null) {
            Appointment appointment = appointmentRepository.findById(appointmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", appointmentId));
            report.setAppointment(appointment);
        }
        if (healthRecordId != null) {
            HealthRecord healthRecord = healthRecordRepository.findById(healthRecordId)
                    .orElseThrow(() -> new ResourceNotFoundException("HealthRecord", "id", healthRecordId));
            report.setHealthRecord(healthRecord);
        }

        report.setPatient(patient);
        report.setHospital(hospital);
        return diagnosticReportRepository.save(report);
    }

    @Override
    public DiagnosticReport getReportById(Long id) {
        return diagnosticReportRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("DiagnosticReport", "id", id));
    }

    @Override
    public DiagnosticReport getReportByCode(String reportCode) {
        return diagnosticReportRepository.findByReportCode(reportCode)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "DiagnosticReport", "reportCode", reportCode));
    }

    @Override
    public DiagnosticReport getReportByExternalApiRef(String externalApiRef) {
        return diagnosticReportRepository.findByExternalApiRef(externalApiRef)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "DiagnosticReport", "externalApiRef", externalApiRef));
    }

    @Override
    public Page<DiagnosticReport> getPatientReports(Long patientId, Pageable pageable) {
        return diagnosticReportRepository.findByPatientIdOrderByCreatedAtDesc(patientId, pageable);
    }

    @Override
    public Page<DiagnosticReport> getPatientReportsBySource(
            Long patientId,
            ReportSourceType sourceType,
            Pageable pageable) {
        return diagnosticReportRepository.findByPatientIdAndSourceTypeOrderByCreatedAtDesc(
                patientId, sourceType, pageable);
    }

    @Override
    public Page<DiagnosticReport> getHospitalReportsByStatus(
            Long hospitalId,
            ReportStatus status,
            Pageable pageable) {
        return diagnosticReportRepository.findByHospitalIdAndReportStatusOrderByCreatedAtDesc(
                hospitalId, status, pageable);
    }

    @Override
    public Page<DiagnosticReport> getReportsByDoctor(Long doctorId, Pageable pageable) {
        return diagnosticReportRepository.findByOrderedByDoctorIdOrderByCreatedAtDesc(doctorId, pageable);
    }

    @Override
    public List<DiagnosticReport> getReportsByAppointment(Long appointmentId) {
        return diagnosticReportRepository.findByAppointmentId(appointmentId);
    }

    @Override
    public List<DiagnosticReport> getReportsByHealthRecord(Long healthRecordId) {
        return diagnosticReportRepository.findByHealthRecordId(healthRecordId);
    }

    @Override
    @Transactional
    public DiagnosticReport updateReportStatus(Long id, ReportStatus status, String findingsSummary) {
        if (status == null) {
            throw new InvalidOperationException("Report status is required");
        }
        DiagnosticReport report = getReportById(id);
        report.setReportStatus(status);
        if (findingsSummary != null) {
            report.setFindingsSummary(findingsSummary);
        }
        if (status == ReportStatus.COMPLETED && report.getReportDate() == null) {
            report.setReportDate(OffsetDateTime.now());
        }
        return diagnosticReportRepository.save(report);
    }
}

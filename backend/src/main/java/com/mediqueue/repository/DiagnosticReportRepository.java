package com.mediqueue.repository;

import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.enums.ReportSourceType;
import com.mediqueue.entity.enums.ReportStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DiagnosticReportRepository extends JpaRepository<DiagnosticReport, Long> {

    Optional<DiagnosticReport> findByReportCode(String reportCode);

    boolean existsByReportCode(String reportCode);

    Optional<DiagnosticReport> findByExternalApiRef(String externalApiRef);

    Page<DiagnosticReport> findByPatientIdOrderByCreatedAtDesc(Long patientId, Pageable pageable);

    Page<DiagnosticReport> findByHospitalIdAndReportStatusOrderByCreatedAtDesc(
            Long hospitalId,
            ReportStatus reportStatus,
            Pageable pageable
    );

    Page<DiagnosticReport> findByOrderedByDoctorIdOrderByCreatedAtDesc(
            Long doctorId,
            Pageable pageable
    );

    List<DiagnosticReport> findByAppointmentId(Long appointmentId);

    List<DiagnosticReport> findByHealthRecordId(Long healthRecordId);

    Page<DiagnosticReport> findByPatientIdAndSourceTypeOrderByCreatedAtDesc(
            Long patientId,
            ReportSourceType sourceType,
            Pageable pageable
    );
}

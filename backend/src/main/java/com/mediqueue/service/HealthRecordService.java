package com.mediqueue.service;

import com.mediqueue.entity.HealthRecord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface HealthRecordService {

    HealthRecord createHealthRecord(
            HealthRecord record,
            Long patientId,
            Long doctorId,
            Long hospitalId,
            Long appointmentId
    );

    HealthRecord getHealthRecordById(Long id);

    HealthRecord getHealthRecordByCode(String recordCode);

    HealthRecord getHealthRecordByAppointmentId(Long appointmentId);

    Page<HealthRecord> getPatientHealthHistory(Long patientId, Pageable pageable);

    Page<HealthRecord> getPatientHealthHistoryByHospital(
            Long patientId,
            Long hospitalId,
            Pageable pageable
    );

    Page<HealthRecord> getDoctorHealthRecords(Long doctorId, Pageable pageable);
}

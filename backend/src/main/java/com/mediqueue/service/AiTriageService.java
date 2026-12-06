package com.mediqueue.service;

import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.enums.TriageUrgency;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface AiTriageService {

    AiTriageLog saveTriageLog(AiTriageLog triageLog, Long patientId, Long appointmentId);

    AiTriageLog getTriageLogById(Long id);

    AiTriageLog getTriageLogByAppointmentId(Long appointmentId);

    Page<AiTriageLog> getPatientTriageLogs(Long patientId, Pageable pageable);

    Page<AiTriageLog> getTriageLogsByUrgency(TriageUrgency urgency, Pageable pageable);
}

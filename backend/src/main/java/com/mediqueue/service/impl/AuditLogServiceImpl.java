package com.mediqueue.service.impl;

import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.AuditAction;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AuditLogRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.AuditLogService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AuditLogServiceImpl implements AuditLogService {

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;
    private final PatientRepository patientRepository;

    public AuditLogServiceImpl(
            AuditLogRepository auditLogRepository,
            UserRepository userRepository,
            PatientRepository patientRepository) {
        this.auditLogRepository = auditLogRepository;
        this.userRepository = userRepository;
        this.patientRepository = patientRepository;
    }

    @Override
    @Transactional
    public AuditLog recordAuditLog(AuditLog auditLog, Long actorUserId, Long patientId) {
        if (auditLog == null || auditLog.getTargetTable() == null || auditLog.getTargetTable().isBlank()) {
            throw new InvalidOperationException("Audit log target table is required");
        }
        if (auditLog.getAction() == null) {
            throw new InvalidOperationException("Audit log action is required");
        }

        if (actorUserId != null) {
            User actor = userRepository.findById(actorUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("User", "id", actorUserId));
            auditLog.setActorUser(actor);
        }
        if (patientId != null) {
            Patient patient = patientRepository.findById(patientId)
                    .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
            auditLog.setPatient(patient);
        }

        return auditLogRepository.save(auditLog);
    }

    @Override
    public AuditLog getAuditLogById(Long id) {
        return auditLogRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AuditLog", "id", id));
    }

    @Override
    public Page<AuditLog> getPatientAuditLogs(Long patientId, Pageable pageable) {
        return auditLogRepository.findByPatientIdOrderByCreatedAtDesc(patientId, pageable);
    }

    @Override
    public Page<AuditLog> getActorAuditLogs(Long actorUserId, Pageable pageable) {
        return auditLogRepository.findByActorUserIdOrderByCreatedAtDesc(actorUserId, pageable);
    }

    @Override
    public Page<AuditLog> getAuditLogsByTarget(
            String targetTable,
            Long targetRecordId,
            Pageable pageable) {
        return auditLogRepository.findByTargetTableAndTargetRecordIdOrderByCreatedAtDesc(
                targetTable, targetRecordId, pageable);
    }

    @Override
    public Page<AuditLog> getAuditLogsByAction(AuditAction action, Pageable pageable) {
        return auditLogRepository.findByActionOrderByCreatedAtDesc(action, pageable);
    }
}

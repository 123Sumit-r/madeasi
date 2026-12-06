package com.mediqueue.repository;

import com.mediqueue.entity.AuditLog;
import com.mediqueue.entity.enums.AuditAction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    Page<AuditLog> findByPatientIdOrderByCreatedAtDesc(Long patientId, Pageable pageable);

    Page<AuditLog> findByActorUserIdOrderByCreatedAtDesc(Long actorUserId, Pageable pageable);

    Page<AuditLog> findByTargetTableAndTargetRecordIdOrderByCreatedAtDesc(
            String targetTable,
            Long targetRecordId,
            Pageable pageable
    );

    Page<AuditLog> findByActionOrderByCreatedAtDesc(AuditAction action, Pageable pageable);
}

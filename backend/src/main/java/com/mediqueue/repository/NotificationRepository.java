package com.mediqueue.repository;

import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByUserIdAndNotificationTypeInOrderByCreatedAtDesc(Long userId, List<String> types);

    Page<Notification> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);

    Page<Notification> findByUserIdAndReadAtIsNullOrderByCreatedAtDesc(
            Long userId,
            Pageable pageable
    );

    List<Notification> findByAppointmentIdOrderByCreatedAtDesc(Long appointmentId);

    Page<Notification> findByStatus(NotificationStatus status, Pageable pageable);

    Page<Notification> findByUserIdAndChannelOrderByCreatedAtDesc(
            Long userId,
            NotificationChannel channel,
            Pageable pageable
    );

    long countByUserIdAndReadAtIsNull(Long userId);
}

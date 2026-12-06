package com.mediqueue.service;

import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface NotificationService {

    Notification createNotification(Notification notification, Long userId, Long appointmentId);

    Notification getNotificationById(Long id);

    Page<Notification> getUserNotifications(Long userId, Pageable pageable);

    Page<Notification> getUnreadUserNotifications(Long userId, Pageable pageable);

    Page<Notification> getUserNotificationsByChannel(
            Long userId,
            NotificationChannel channel,
            Pageable pageable
    );

    List<Notification> getNotificationsByAppointment(Long appointmentId);

    long getUnreadCount(Long userId);

    Notification markAsRead(Long id);

    Notification updateDeliveryStatus(Long id, NotificationStatus status, String providerMessageId);
}

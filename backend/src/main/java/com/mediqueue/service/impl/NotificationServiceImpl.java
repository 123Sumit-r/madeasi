package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.NotificationRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.NotificationService;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class NotificationServiceImpl implements NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final AppointmentRepository appointmentRepository;

    public NotificationServiceImpl(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            AppointmentRepository appointmentRepository) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.appointmentRepository = appointmentRepository;
    }

    @Override
    @Transactional
    public Notification createNotification(Notification notification, Long userId, Long appointmentId) {
        if (notification == null || userId == null) {
            throw new InvalidOperationException("Notification details and userId are required");
        }
        if (notification.getMessageBody() == null || notification.getMessageBody().isBlank()) {
            throw new InvalidOperationException("Notification message body is required");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
        if (appointmentId != null) {
            Appointment appointment = appointmentRepository.findById(appointmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", appointmentId));
            notification.setAppointment(appointment);
        }

        notification.setUser(user);
        return notificationRepository.save(notification);
    }

    @Override
    public Notification getNotificationById(Long id) {
        return notificationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Notification", "id", id));
    }

    @Override
    public Page<Notification> getUserNotifications(Long userId, Pageable pageable) {
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable);
    }

    @Override
    public Page<Notification> getUnreadUserNotifications(Long userId, Pageable pageable) {
        return notificationRepository.findByUserIdAndReadAtIsNullOrderByCreatedAtDesc(userId, pageable);
    }

    @Override
    public Page<Notification> getUserNotificationsByChannel(
            Long userId,
            NotificationChannel channel,
            Pageable pageable) {
        return notificationRepository.findByUserIdAndChannelOrderByCreatedAtDesc(
                userId, channel, pageable);
    }

    @Override
    public List<Notification> getNotificationsByAppointment(Long appointmentId) {
        return notificationRepository.findByAppointmentIdOrderByCreatedAtDesc(appointmentId);
    }

    @Override
    public long getUnreadCount(Long userId) {
        return notificationRepository.countByUserIdAndReadAtIsNull(userId);
    }

    @Override
    @Transactional
    public Notification markAsRead(Long id) {
        Notification notification = getNotificationById(id);
        if (notification.getReadAt() == null) {
            notification.setReadAt(OffsetDateTime.now());
        }
        return notificationRepository.save(notification);
    }

    @Override
    @Transactional
    public Notification updateDeliveryStatus(
            Long id,
            NotificationStatus status,
            String providerMessageId) {
        if (status == null) {
            throw new InvalidOperationException("Notification status is required");
        }
        Notification notification = getNotificationById(id);
        notification.setStatus(status);
        if (providerMessageId != null && !providerMessageId.isBlank()) {
            notification.setProviderMessageId(providerMessageId);
        }
        if ((status == NotificationStatus.SENT || status == NotificationStatus.DELIVERED)
                && notification.getSentAt() == null) {
            notification.setSentAt(OffsetDateTime.now());
        }
        return notificationRepository.save(notification);
    }
}

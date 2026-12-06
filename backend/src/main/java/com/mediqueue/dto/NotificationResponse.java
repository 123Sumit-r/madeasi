package com.mediqueue.dto;

import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import java.time.OffsetDateTime;

public record NotificationResponse(
        Long id,
        Long userId,
        Long appointmentId,
        NotificationChannel channel,
        String notificationType,
        String recipientAddress,
        String subject,
        String messageBody,
        NotificationStatus status,
        String providerMessageId,
        OffsetDateTime sentAt,
        OffsetDateTime readAt,
        OffsetDateTime createdAt
) {
    public static NotificationResponse from(Notification notification) {
        return new NotificationResponse(
                notification.getId(),
                notification.getUser() != null ? notification.getUser().getId() : null,
                notification.getAppointment() != null ? notification.getAppointment().getId() : null,
                notification.getChannel(),
                notification.getNotificationType(),
                notification.getRecipientAddress(),
                notification.getSubject(),
                notification.getMessageBody(),
                notification.getStatus(),
                notification.getProviderMessageId(),
                notification.getSentAt(),
                notification.getReadAt(),
                notification.getCreatedAt()
        );
    }
}

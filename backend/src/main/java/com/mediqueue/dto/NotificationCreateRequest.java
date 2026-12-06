package com.mediqueue.dto;

import com.mediqueue.entity.enums.NotificationChannel;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record NotificationCreateRequest(
        @NotNull(message = "User ID is required")
        Long userId,

        Long appointmentId,

        @NotNull(message = "Channel is required")
        NotificationChannel channel,

        @NotBlank(message = "Notification type is required")
        @Size(max = 50)
        String notificationType,

        @NotBlank(message = "Recipient address is required")
        @Size(max = 255)
        String recipientAddress,

        @Size(max = 200)
        String subject,

        @NotBlank(message = "Message body is required")
        String messageBody
) {
}

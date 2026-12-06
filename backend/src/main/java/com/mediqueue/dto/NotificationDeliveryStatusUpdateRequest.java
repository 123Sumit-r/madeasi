package com.mediqueue.dto;

import com.mediqueue.entity.enums.NotificationStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record NotificationDeliveryStatusUpdateRequest(
        @NotNull(message = "Notification status is required")
        NotificationStatus status,

        @Size(max = 120)
        String providerMessageId
) {
}

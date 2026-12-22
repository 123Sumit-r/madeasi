package com.mediqueue.controller;

import com.mediqueue.dto.NotificationCreateRequest;
import com.mediqueue.dto.NotificationDeliveryStatusUpdateRequest;
import com.mediqueue.dto.NotificationResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.Notification;
import com.mediqueue.exception.InvalidOperationException;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import java.util.Set;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.service.NotificationService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'DOCTOR') or (!@environment.matchesProfiles('local') and hasRole('HOSPITAL_ADMIN'))")
    public ResponseEntity<NotificationResponse> createNotification(
            @Valid @RequestBody NotificationCreateRequest request) {
        if (Set.of("DOCTOR_VISIT","DOCTOR_APPLICATION","HOSPITAL_APPLICATION","HOSPITAL_CANCELLATION", "EMERGENCY_LEAVE", "EMERGENCY_WITHDRAWN").contains(request.notificationType())) {
            throw new InvalidOperationException("This notification type is reserved for system events.");
        }
        Notification notification = new Notification();
        notification.setChannel(request.channel());
        notification.setNotificationType(request.notificationType());
        notification.setRecipientAddress(request.recipientAddress());
        notification.setSubject(request.subject());
        notification.setMessageBody(request.messageBody());

        Notification saved = notificationService.createNotification(
                notification,
                request.userId(),
                request.appointmentId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(NotificationResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessNotification(authentication, #id)")
    public ResponseEntity<NotificationResponse> getNotificationById(@PathVariable Long id) {
        return ResponseEntity.ok(
                NotificationResponse.from(notificationService.getNotificationById(id)));
    }

    @GetMapping("/user/{userId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #userId)")
    public ResponseEntity<PagedResponse<NotificationResponse>> getUserNotifications(
            @PathVariable Long userId,
            @RequestParam(required = false) NotificationChannel channel,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Notification> page = channel != null
                ? notificationService.getUserNotificationsByChannel(userId, channel, pageable)
                : notificationService.getUserNotifications(userId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, NotificationResponse::from));
    }

    @GetMapping("/user/{userId}/unread")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #userId)")
    public ResponseEntity<PagedResponse<NotificationResponse>> getUnreadUserNotifications(
            @PathVariable Long userId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Notification> page = notificationService.getUnreadUserNotifications(userId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, NotificationResponse::from));
    }

    @GetMapping("/user/{userId}/unread-count")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isUserSelf(authentication, #userId)")
    public ResponseEntity<Map<String, Long>> getUnreadCount(@PathVariable Long userId) {
        long unreadCount = notificationService.getUnreadCount(userId);
        return ResponseEntity.ok(Map.of("unreadCount", unreadCount));
    }

    @GetMapping("/appointment/{appointmentId}")
    @Transactional(readOnly = true)
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #appointmentId)")
    public ResponseEntity<List<NotificationResponse>> getNotificationsByAppointment(
            @PathVariable Long appointmentId, Authentication auth) {
        boolean patient = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_PATIENT"));
        List<NotificationResponse> response = notificationService
                .getNotificationsByAppointment(appointmentId)
                .stream()
                .filter(n -> !patient || n.getUser().getEmail().equalsIgnoreCase(auth.getName()))
                .map(NotificationResponse::from)
                .toList();
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/read")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessNotification(authentication, #id)")
    public ResponseEntity<NotificationResponse> markAsRead(@PathVariable Long id) {
        return ResponseEntity.ok(NotificationResponse.from(notificationService.markAsRead(id)));
    }

    @PatchMapping("/{id}/delivery-status")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or (hasRole('HOSPITAL_ADMIN') and @authz.canAccessNotification(authentication, #id))")
    public ResponseEntity<NotificationResponse> updateDeliveryStatus(
            @PathVariable Long id,
            @Valid @RequestBody NotificationDeliveryStatusUpdateRequest request) {
        Notification updated = notificationService.updateDeliveryStatus(
                id,
                request.status(),
                request.providerMessageId()
        );
        return ResponseEntity.ok(NotificationResponse.from(updated));
    }
}

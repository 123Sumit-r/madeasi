package com.mediqueue.controller;

import com.mediqueue.dto.AppointmentResponse;
import com.mediqueue.dto.NotificationResponse;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.NotificationRepository;
import com.mediqueue.repository.UserRepository;
import java.security.Principal;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local & !beta")
public class PatientEmergencyController {
    private final UserRepository users;
    private final AppointmentRepository appointments;
    private final NotificationRepository notifications;

    public PatientEmergencyController(UserRepository users, AppointmentRepository appointments,
                                      NotificationRepository notifications) {
        this.users = users;
        this.appointments = appointments;
        this.notifications = notifications;
    }

    public record Updates(List<AppointmentResponse> affected, List<NotificationResponse> notices) {}

    @GetMapping("/api/v1/patients/me/emergency-updates")
    @PreAuthorize("hasRole('PATIENT')")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResponseEntity<Updates> updates(Principal principal) {
        var user = users.findByEmailIgnoreCase(principal.getName())
                .orElseThrow(() -> new AccessDeniedException("Patient account required"));
        var affected = appointments.findByPatientUserIdAndStatusOrderByAppointmentDateAscSlotTimeAsc(
                user.getId(), AppointmentStatus.EMERGENCY_LEAVE);
        var notices = notifications.findByUserIdAndNotificationTypeInOrderByCreatedAtDesc(user.getId(),
                List.of("EMERGENCY_LEAVE", "EMERGENCY_WITHDRAWN"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Updates(
                affected.stream().map(AppointmentResponse::from).toList(),
                notices.stream().map(NotificationResponse::from).toList()));
    }
}

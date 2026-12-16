package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.NotificationService;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(NotificationController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class NotificationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private NotificationService notificationService;

    private Notification sampleNotification(Long id, NotificationStatus status) {
        User user = new User();
        user.setId(5L);

        Appointment appointment = new Appointment();
        appointment.setId(100L);

        Notification notification = new Notification();
        notification.setId(id);
        notification.setUser(user);
        notification.setAppointment(appointment);
        notification.setChannel(NotificationChannel.EMAIL);
        notification.setNotificationType("TOKEN_CALL");
        notification.setRecipientAddress("patient@example.com");
        notification.setSubject("Your Turn Is Next");
        notification.setMessageBody("Please proceed to Consultation Room 4.");
        notification.setStatus(status);
        return notification;
    }

    @Test
    void createNotificationReturnsCreatedDto() throws Exception {
        when(notificationService.createNotification(any(Notification.class), eq(5L), eq(100L)))
                .thenReturn(sampleNotification(25L, NotificationStatus.PENDING));

        String payload = """
                {
                  "userId": 5,
                  "appointmentId": 100,
                  "channel": "EMAIL",
                  "notificationType": "TOKEN_CALL",
                  "recipientAddress": "patient@example.com",
                  "subject": "Your Turn Is Next",
                  "messageBody": "Please proceed to Consultation Room 4."
                }
                """;

        mockMvc.perform(post("/api/v1/notifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(25))
                .andExpect(jsonPath("$.channel").value("EMAIL"))
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void createNotificationInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "userId": null,
                  "channel": null,
                  "notificationType": "",
                  "recipientAddress": "",
                  "messageBody": ""
                }
                """;

        mockMvc.perform(post("/api/v1/notifications")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.userId").exists())
                .andExpect(jsonPath("$.validationErrors.channel").exists())
                .andExpect(jsonPath("$.validationErrors.notificationType").exists())
                .andExpect(jsonPath("$.validationErrors.recipientAddress").exists())
                .andExpect(jsonPath("$.validationErrors.messageBody").exists());
    }

    @Test
    void getUnreadAndPatchNotificationEndpointsReturnOk() throws Exception {
        Notification sent = sampleNotification(25L, NotificationStatus.SENT);
        sent.setProviderMessageId("msg_991");
        sent.setReadAt(OffsetDateTime.now());

        when(notificationService.getUserNotificationsByChannel(
                eq(5L), eq(NotificationChannel.EMAIL), any()))
                .thenReturn(new PageImpl<>(List.of(sent), PageRequest.of(0, 20), 1));
        when(notificationService.getUnreadUserNotifications(eq(5L), any()))
                .thenReturn(new PageImpl<>(List.of(sent), PageRequest.of(0, 20), 1));
        when(notificationService.getUnreadCount(5L)).thenReturn(3L);
        when(notificationService.markAsRead(25L)).thenReturn(sent);
        when(notificationService.updateDeliveryStatus(25L, NotificationStatus.SENT, "msg_991"))
                .thenReturn(sent);

        mockMvc.perform(get("/api/v1/notifications/user/5").param("channel", "EMAIL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].channel").value("EMAIL"));

        mockMvc.perform(get("/api/v1/notifications/user/5/unread"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/notifications/user/5/unread-count"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(3));

        mockMvc.perform(patch("/api/v1/notifications/25/read"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(25))
                .andExpect(jsonPath("$.readAt").exists());

        mockMvc.perform(patch("/api/v1/notifications/25/delivery-status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"SENT\", \"providerMessageId\": \"msg_991\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.providerMessageId").value("msg_991"));
    }

    @Test
    void getMissingNotificationReturnsNotFound() throws Exception {
        when(notificationService.getNotificationById(999L))
                .thenThrow(new ResourceNotFoundException("Notification", "id", 999L));

        mockMvc.perform(get("/api/v1/notifications/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

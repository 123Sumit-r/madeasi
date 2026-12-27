package com.mediqueue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.mediqueue.dto.ClinicalNote;
import com.mediqueue.email.EmailService;
import com.mediqueue.entity.Notification;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

class FollowUpServiceTest {

    @Test
    void dueTodayIsARecommendationAndDoesNotClaimABooking() {
        var db=mock(JdbcTemplate.class);
        var notices=mock(NotificationService.class);
        var service=new FollowUpService(db,notices,mock(LiveUpdates.class));
        var today=LocalDate.of(2026,12,27);
        when(db.queryForList(anyString(),eq(today.plusDays(3)),eq(today.plusDays(1)),eq(today)))
                .thenReturn(List.of(Map.of("id",10L,"patient_id",20L,"doctor_id",30L,"hospital_id",40L,
                        "recommended_date",Date.valueOf(today),"status","RECOMMENDED","original_appointment_id",50L)));
        when(db.queryForList(anyString(),eq(Long.class),eq(20L),eq(20L))).thenReturn(List.of(100L));
        when(db.queryForList(anyString(),eq(Long.class),eq(10L),eq(100L),eq("DUE_TODAY"),any()))
                .thenReturn(List.of(1L));
        var saved=new Notification();
        saved.setId(12L);
        when(notices.createNotification(any(),eq(100L),eq(50L))).thenReturn(saved);
        assertThat(service.processDueReminders(today)).isEqualTo(1);
        var message=org.mockito.ArgumentCaptor.forClass(Notification.class);
        verify(notices).createNotification(message.capture(),eq(100L),eq(50L));
        assertThat(message.getValue().getMessageBody()).contains("due today","book a visit").doesNotContain("scheduled");
    }

    @Test
    void scheduledRemindersRespectThreeOneZeroAndOverdueDeduplicationWithoutFailingOnEmailError() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        NotificationService notifications = mock(NotificationService.class);
        LiveUpdates live = mock(LiveUpdates.class);
        EmailService failingEmail = mock(EmailService.class);

        when(failingEmail.send(any())).thenThrow(new RuntimeException("Simulated SMTP outage"));

        FollowUpService service = new FollowUpService(db, notifications, live);
        ReflectionTestUtils.setField(service, "emailService", failingEmail);
        ReflectionTestUtils.setField(service, "appBaseUrl", "http://localhost:5173");

        LocalDate today = LocalDate.of(2026, 12, 25);
        when(db.queryForList(anyString(), eq(today.plusDays(3)), eq(today.plusDays(1)), eq(today)))
                .thenReturn(List.of(
                        Map.of(
                                "id", 10L,
                                "patient_id", 20L,
                                "doctor_id", 30L,
                                "hospital_id", 40L,
                                "recommended_date", Date.valueOf(today.plusDays(3)),
                                "status", "RECOMMENDED",
                                "original_appointment_id", 50L
                        ),
                        Map.of(
                                "id", 11L,
                                "patient_id", 21L,
                                "doctor_id", 30L,
                                "hospital_id", 40L,
                                "recommended_date", Date.valueOf(today.minusDays(1)),
                                "status", "OVERDUE",
                                "original_appointment_id", 51L
                        )
                ));

        // Recipients lookup returns 1 patient user per follow-up
        when(db.queryForList(anyString(), eq(Long.class), eq(20L), eq(20L))).thenReturn(List.of(100L));
        when(db.queryForList(anyString(), eq(Long.class), eq(21L), eq(21L))).thenReturn(List.of(101L));
        when(db.queryForList(anyString(), eq(String.class), any())).thenReturn(List.of("Synthetic Clinic"));

        // First call claims both reminder slots; second call hits ON CONFLICT DO NOTHING (empty list)
        when(db.queryForList(anyString(), eq(Long.class), eq(10L), eq(100L), eq("BEFORE_3_DAYS"), any()))
                .thenReturn(List.of(1L))
                .thenReturn(List.of());
        when(db.queryForList(anyString(), eq(Long.class), eq(11L), eq(101L), eq("OVERDUE"), any()))
                .thenReturn(List.of(2L))
                .thenReturn(List.of());

        Notification saved1 = new Notification();
        saved1.setId(500L);
        Notification saved2 = new Notification();
        saved2.setId(501L);
        when(notifications.createNotification(any(Notification.class), eq(100L), eq(50L))).thenReturn(saved1);
        when(notifications.createNotification(any(Notification.class), eq(101L), eq(51L))).thenReturn(saved2);

        when(db.queryForList(anyString(), eq(String.class), eq(100L))).thenReturn(List.of("pat@example.com"));
        when(db.queryForList(anyString(), eq(String.class), eq(101L))).thenReturn(List.of("rel@example.com"));

        int firstRun = service.processDueReminders(today);
        int secondRun = service.processDueReminders(today);

        assertThat(firstRun).isEqualTo(2);
        assertThat(secondRun).isEqualTo(0);
        verify(notifications, times(1)).createNotification(any(Notification.class), eq(100L), eq(50L));
        verify(notifications, times(1)).createNotification(any(Notification.class), eq(101L), eq(51L));
    }

    @Test
    void skippingFollowUpWhenDoctorSelectsNoFollowUpCreatesNoRecommendation() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        FollowUpService service = new FollowUpService(
                db, mock(NotificationService.class), mock(LiveUpdates.class));

        ClinicalNote noFollowUp = new ClinicalNote(
                "Mild cold", null, null, null, null, null, null, null, null,
                "Viral URTI", "Rest and fluids", null, null, LocalDate.now(),
                null, null, null, Boolean.FALSE, null, null);

        Long id = service.recordFromConsultation(99L, 1L, 2L, 3L, 4L, noFollowUp);
        assertThat(id).isNull();
    }
}

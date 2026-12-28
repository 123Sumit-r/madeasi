package com.mediqueue.service;

import com.mediqueue.dto.ClinicalNote;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.email.EmailService;
import com.mediqueue.email.EmailTemplates;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !beta")
@Transactional
public class FollowUpService {

    private static final String FOLLOW_UP_WEB_PATH = "/dashboard/patient#my-health-records";

    private final JdbcTemplate db;
    private final NotificationService notifications;
    private final LiveUpdates live;

    @Autowired(required = false)
    private EmailService emailService;

    @Autowired private LabAlerts labAlerts;

    @org.springframework.beans.factory.annotation.Value("${app.base-url:http://localhost:5173}")
    private String appBaseUrl;

    public FollowUpService(JdbcTemplate db, NotificationService notifications, LiveUpdates live) {
        this.db = db;
        this.notifications = notifications;
        this.live = live;
    }

    private static LocalDate today() {
        return LocalDate.now(DoctorSchedule.ZONE);
    }

    private long actorUserId(String email) {
        return db.queryForList("""
                SELECT id FROM users
                WHERE lower(email) = lower(?) AND is_active AND role = 'PATIENT'
                """, Long.class, email)
                .stream()
                .findFirst()
                .orElseThrow(() -> new AccessDeniedException("Active patient account required."));
    }

    /**
     * Records a follow-up recommendation created at consultation completion without
     * ever duplicating on repeated requests or bypassing patient privacy.
     */
    public Long recordFromConsultation(
            long appointmentId,
            long patientId,
            Long healthRecordId,
            long doctorId,
            long hospitalId,
            ClinicalNote note) {
        var lab=note.diagnostics();
        if (lab!=null && lab.reportBased()) {
            return db.queryForObject("""
                insert into follow_up_recommendations(patient_id,original_appointment_id,health_record_id,doctor_id,
                    hospital_id,follow_up_type,reason,instructions,recommended_days,review_deadline,status)
                values(?,?,?,?,?,'REPORT_BASED',?,?,?,?,'WAITING_FOR_REPORT')
                on conflict(original_appointment_id) do update set original_appointment_id=excluded.original_appointment_id returning id
                """,Long.class,patientId,appointmentId,healthRecordId,doctorId,hospitalId,
                    lab.reviewReason(),lab.reviewInstructions(),lab.intervalDays(),lab.deadline());
        }
        LocalDate targetDate = note.resolveFollowUpDate(today());
        String reason = note.resolveFollowUpReason();
        if (targetDate == null && (reason == null || reason.isBlank()) && !Boolean.TRUE.equals(note.followUpRequired())) {
            return null;
        }
        if (targetDate == null) {
            targetDate = today().plusDays(note.followUpDays() != null ? note.followUpDays() : 7);
        }
        String finalReason = (reason != null && !reason.isBlank())
                ? reason
                : "Doctor-recommended follow-up checkup";
        String instructions = note.advice() != null ? note.advice().trim() : null;

        List<Long> insertedIds = db.queryForList("""
                INSERT INTO follow_up_recommendations (
                    patient_id, original_appointment_id, health_record_id, doctor_id, hospital_id,
                    recommended_date, recommended_days, reason, instructions, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECOMMENDED')
                ON CONFLICT (original_appointment_id) DO NOTHING
                RETURNING id
                """, Long.class,
                patientId, appointmentId, healthRecordId, doctorId, hospitalId,
                targetDate, note.followUpDays(), finalReason, instructions);

        if (insertedIds.isEmpty()) {
            return db.queryForObject(
                    "SELECT id FROM follow_up_recommendations WHERE original_appointment_id = ?",
                    Long.class, appointmentId);
        }
        long followUpId = insertedIds.getFirst();
        dispatchReminderForFollowUp(followUpId, patientId, doctorId, hospitalId, targetDate, "RECOMMENDED", appointmentId);
        return followUpId;
    }

    /**
     * Validates and attaches an appointment booking to an open follow-up recommendation.
     */
    public void validateBooking(long followUpId, long hospital, long patient, Long actorUserId) {
        var rows = db.queryForList("""
                SELECT id, patient_id, doctor_id, hospital_id, status
                FROM follow_up_recommendations
                WHERE id = ?
                FOR UPDATE
                """, followUpId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Follow-up recommendation", "id", followUpId);
        }
        var row = rows.getFirst();
        long targetPatientId = ((Number) row.get("patient_id")).longValue();
        String status = String.valueOf(row.get("status"));

        if (!Objects.equals(row.get("hospital_id"),hospital))
            throw new InvalidOperationException("Choose a doctor at the original hospital.");
        if (targetPatientId!=patient) {
            throw new InvalidOperationException("Follow-up recommendation belongs to a different patient.");
        }
        if (!"RECOMMENDED".equals(status) && !"OVERDUE".equals(status)) {
            throw new InvalidOperationException("This follow-up recommendation is already " + status.toLowerCase() + ".");
        }

        // Verify caller owns the patient or holds an active family link.
        if (actorUserId != null) {
            Boolean allowed = db.queryForObject("""
                    SELECT (
                        EXISTS (SELECT 1 FROM patients p WHERE p.id = ? AND p.user_id = ?)
                        OR EXISTS (
                            SELECT 1 FROM family_members fm JOIN patients p ON p.id=fm.patient_id
                            WHERE fm.owner_user_id = ? AND fm.patient_id = ? AND fm.consent_status = 'GRANTED'
                            AND (fm.share_medical_history OR (p.user_id IS NULL AND NOT p.has_account AND fm.is_guardian = TRUE AND p.identity_verified AND p.date_of_birth > (now() at time zone 'Asia/Kolkata')::date-interval '18 years'))
                        )
                    )
                    """, Boolean.class, targetPatientId, actorUserId, actorUserId, targetPatientId);
            if (!Boolean.TRUE.equals(allowed)) {
                throw new AccessDeniedException("Not authorized to book this follow-up.");
            }
        }

    }

    public void linkBooking(long followUpId, Appointment bookedAppointment, Long actorUserId) {
        long targetPatientId=bookedAppointment.getPatient().getId();
        validateBooking(followUpId,bookedAppointment.getHospital().getId(),bookedAppointment.getPatient().getId(),actorUserId);
        db.update("""
                UPDATE follow_up_recommendations
                SET status = 'BOOKED', booked_appointment_id = ?, updated_at = clock_timestamp()
                WHERE id = ?
                """, bookedAppointment.getId(), followUpId);

        db.update("""
                INSERT INTO audit_logs(actor_user_id, patient_id, target_table, target_record_id, action, details_json)
                VALUES (?, ?, 'follow_up_recommendations', ?, 'UPDATE',
                        jsonb_build_object('event', 'FOLLOW_UP_BOOKED', 'appointmentId', ?))
                """, actorUserId, targetPatientId, followUpId, bookedAppointment.getId());

        labAlerts.patient(bookedAppointment.getId(),"FOLLOW_UP_BOOKED","Follow-up appointment booked");
        notifyPatientAndBooker(targetPatientId);
    }

    // Caller holds the request lock. Concurrent releases of siblings see each other's commits.
    void evaluate(long appointment,boolean earlier) {
        var ready=db.queryForList("""
            update follow_up_recommendations f set status='RECOMMENDED',updated_at=clock_timestamp(),
                recommended_date=case when ? then ?::date else least(review_deadline,?::date+recommended_days) end
            where original_appointment_id=? and status='WAITING_FOR_REPORT'
              and (? or (exists(select from lab_required where follow_up_id=f.id)
                   and not exists(select from lab_required x join lab_tests t on t.id=x.test_id
                          where x.follow_up_id=f.id and t.status<>'REPORT_AVAILABLE')))
            returning id
            """,Long.class,earlier,today(),today(),appointment,earlier);
        if (!ready.isEmpty()) labAlerts.patient(appointment,"FOLLOW_UP_READY",
                earlier?"Earlier clinical review requested":"Reports ready for follow-up booking");
    }

    public void markCompletedForAppointment(long appointmentId) {
        var ids = db.queryForList("""
                SELECT id FROM follow_up_recommendations
                WHERE (booked_appointment_id = ?
                       OR id = (SELECT follow_up_id FROM appointments WHERE id = ?))
                  AND status IN ('BOOKED', 'RECOMMENDED', 'OVERDUE')
                FOR UPDATE
                """, Long.class, appointmentId, appointmentId);
        for (long followUpId : ids) {
            db.update("""
                    UPDATE follow_up_recommendations
                    SET status = 'COMPLETED', completed_appointment_id = ?, updated_at = clock_timestamp()
                    WHERE id = ?
                    """, appointmentId, followUpId);
        }
    }

    public void releaseOnAppointmentCancel(long appointmentId) {
        LocalDate now = today();
        db.update("""
                UPDATE follow_up_recommendations
                SET status = CASE WHEN recommended_date < ? THEN 'OVERDUE' ELSE 'RECOMMENDED' END,
                    booked_appointment_id = NULL,
                    updated_at = clock_timestamp()
                WHERE booked_appointment_id = ? AND status = 'BOOKED'
                """, now, appointmentId);
    }

    public Map<String, Object> followUpContextForConsultation(long appointmentId) {
        var rows = db.queryForList("""
                SELECT fu.id, fu.follow_up_type, to_char(fu.recommended_date, 'YYYY-MM-DD') AS recommended_date,
                       fu.reason, fu.instructions,
                       fu.original_appointment_id,
                       to_char(orig.appointment_date, 'YYYY-MM-DD') AS previous_visit_date,
                       d.full_name AS recommended_by_doctor, h.name AS original_hospital
                FROM appointments a
                JOIN follow_up_recommendations fu ON fu.id = a.follow_up_id
                JOIN appointments orig ON orig.id = fu.original_appointment_id
                JOIN doctors d ON d.id = fu.doctor_id
                JOIN hospitals h ON h.id = fu.hospital_id
                WHERE a.id = ?
                """, appointmentId);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    public List<Map<String, Object>> listForPatient(long patientId) {
        LocalDate now = today();
        // Keep overdue state consistent dynamically without requiring cron tick first.
        db.update("""
                UPDATE follow_up_recommendations
                SET status = 'OVERDUE', updated_at = clock_timestamp()
                WHERE patient_id = ? AND status = 'RECOMMENDED' AND recommended_date < ?
                """, patientId, now);

        return db.queryForList("""
                SELECT fu.id,fu.follow_up_type,fu.review_deadline::text,
                       (select count(*) from lab_required where follow_up_id=fu.id) required_count,
                       (select count(*) from lab_required x join lab_tests t on t.id=x.test_id
                         where x.follow_up_id=fu.id and t.status='REPORT_AVAILABLE') available_count,
                       (select string_agg(t.name||' #'||t.id,', ' order by t.id) from lab_required x
                         join lab_tests t on t.id=x.test_id where x.follow_up_id=fu.id) report_refs,
                       fu.patient_id,
                       p.full_name AS patient_name,
                       p.madeasi_health_id AS health_id,
                       fu.original_appointment_id,
                       to_char(orig.appointment_date, 'YYYY-MM-DD') AS previous_visit_date,
                       fu.doctor_id,
                       d.full_name AS doctor_name,
                       d.specialization,
                       fu.hospital_id,
                       h.name AS hospital_name,
                       to_char(fu.recommended_date, 'YYYY-MM-DD') AS recommended_date,
                       fu.recommended_days,
                       fu.reason,
                       fu.instructions,
                       fu.status,
                       fu.booked_appointment_id,
                       to_char(ba.appointment_date, 'YYYY-MM-DD') AS booked_date,
                       to_char(ba.slot_time, 'HH24:MI:SS') AS booked_slot,
                       ba.status AS booked_status,
                       fu.completed_appointment_id,
                       fu.created_at
                FROM follow_up_recommendations fu
                JOIN patients p ON p.id = fu.patient_id
                JOIN appointments orig ON orig.id = fu.original_appointment_id
                JOIN doctors d ON d.id = fu.doctor_id
                JOIN hospitals h ON h.id = fu.hospital_id
                LEFT JOIN appointments ba ON ba.id = fu.booked_appointment_id
                WHERE fu.patient_id = ?
                ORDER BY CASE fu.status
                           WHEN 'OVERDUE' THEN 0
                           WHEN 'RECOMMENDED' THEN 1
                           WHEN 'BOOKED' THEN 2
                           WHEN 'COMPLETED' THEN 3
                           ELSE 4
                         END,
                         fu.recommended_date ASC,
                         fu.id DESC
                """, patientId);
    }

    public List<Map<String, Object>> listMine(String email) {
        long userId = actorUserId(email);
        Long patientId = db.queryForList("SELECT id FROM patients WHERE user_id = ?", Long.class, userId)
                .stream()
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "userId", userId));
        return listForPatient(patientId);
    }

    public Map<String, Object> prepareBooking(String email, long followUpId) {
        long userId = actorUserId(email);
        var rows = db.queryForList("""
                SELECT fu.id, fu.follow_up_type, fu.patient_id, p.full_name AS patient_name, p.madeasi_health_id AS health_id,
                       p.user_id AS patient_user_id,
                       fu.doctor_id, d.full_name AS doctor_name, d.specialization, d.is_available AS doctor_available,
                       fu.hospital_id, h.name AS hospital_name,
                       to_char(fu.recommended_date, 'YYYY-MM-DD') AS recommended_date,
                       fu.reason, fu.status, fu.original_appointment_id,fu.recommended_days,fu.review_deadline::text,
                       (select string_agg(t.name||' #'||t.id,', ' order by t.id) from lab_required x
                         join lab_tests t on t.id=x.test_id where x.follow_up_id=fu.id) report_refs,
                       to_char(orig.appointment_date, 'YYYY-MM-DD') AS previous_visit_date
                FROM follow_up_recommendations fu
                JOIN patients p ON p.id = fu.patient_id
                JOIN appointments orig ON orig.id = fu.original_appointment_id
                JOIN doctors d ON d.id = fu.doctor_id
                JOIN hospitals h ON h.id = fu.hospital_id
                WHERE fu.id = ?
                """, followUpId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Follow-up recommendation", "id", followUpId);
        }
        var row = rows.getFirst();
        long patientId = ((Number) row.get("patient_id")).longValue();
        Long patientUserId = row.get("patient_user_id") instanceof Number n ? n.longValue() : null;

        boolean isSelf = Objects.equals(patientUserId, userId);
        boolean isFamily = !isSelf && Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM family_members fm JOIN patients p ON p.id=fm.patient_id
                    WHERE fm.owner_user_id = ? AND fm.patient_id = ? AND fm.consent_status = 'GRANTED'
                    AND (fm.share_medical_history OR (p.user_id IS NULL AND NOT p.has_account AND fm.is_guardian = TRUE AND p.identity_verified AND p.date_of_birth > (now() at time zone 'Asia/Kolkata')::date-interval '18 years'))
                )
                """, Boolean.class, userId, patientId));
        if (!isSelf && !isFamily) {
            throw new AccessDeniedException("Not authorized to book this follow-up.");
        }
        return new LinkedHashMap<>(row) {{
            put("isFamily", isFamily);
        }};
    }

    public void cancelFollowUp(String email, long followUpId, String reason) {
        long userId = actorUserId(email);
        var rows = db.queryForList("""
                SELECT fu.id, fu.patient_id, fu.status, p.user_id AS patient_user_id, p.date_of_birth,
                       p.has_account
                FROM follow_up_recommendations fu
                JOIN patients p ON p.id = fu.patient_id
                WHERE fu.id = ?
                FOR UPDATE OF fu
                """, followUpId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Follow-up recommendation", "id", followUpId);
        }
        var row = rows.getFirst();
        long patientId = ((Number) row.get("patient_id")).longValue();
        Long patientUserId = row.get("patient_user_id") instanceof Number n ? n.longValue() : null;
        boolean isSelf = Objects.equals(patientUserId, userId);

        boolean isAuthorizedGuardianOrConsent = !isSelf && Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM family_members fm
                    JOIN patients p ON p.id = fm.patient_id
                    WHERE fm.owner_user_id = ? AND fm.patient_id = ? AND fm.consent_status = 'GRANTED'
                      AND (fm.share_medical_history = TRUE
                           OR (p.user_id IS NULL AND NOT p.has_account AND fm.is_guardian = TRUE AND p.identity_verified AND p.date_of_birth > (now() at time zone 'Asia/Kolkata')::date-interval '18 years'))
                )
                """, Boolean.class, userId, patientId));
        if (!isSelf && !isAuthorizedGuardianOrConsent) {
            throw new AccessDeniedException("Not authorized to cancel this follow-up recommendation.");
        }
        String status = String.valueOf(row.get("status"));
        if ("COMPLETED".equals(status) || "CANCELLED".equals(status)) {
            throw new InvalidOperationException("Completed or already cancelled follow-ups cannot be cancelled.");
        }
        db.update("""
                UPDATE follow_up_recommendations
                SET status = 'CANCELLED', cancelled_at = clock_timestamp(),
                    cancelled_reason = ?, updated_at = clock_timestamp()
                WHERE id = ?
                """, reason != null ? reason.trim() : null, followUpId);

        db.update("""
                INSERT INTO audit_logs(actor_user_id, patient_id, target_table, target_record_id, action, details_json)
                VALUES (?, ?, 'follow_up_recommendations', ?, 'UPDATE', jsonb_build_object('event', 'FOLLOW_UP_CANCELLED'))
                """, userId, patientId, followUpId);
    }

    /**
     * Persistent scheduler that issues non-duplicate 3-day, 1-day, due-today, and overdue reminders.
     */
    @Scheduled(fixedDelay = 300000)
    public void runScheduledReminders() {
        processDueReminders(today());
    }

    public int processDueReminders(LocalDate asOf) {
        LocalDate target = asOf != null ? asOf : today();
        db.update("""
                UPDATE follow_up_recommendations
                SET status = 'OVERDUE', updated_at = clock_timestamp()
                WHERE status = 'RECOMMENDED' AND recommended_date < ?
                """, target);

        var candidates = db.queryForList("""
                SELECT fu.id, fu.patient_id, fu.doctor_id, fu.hospital_id,
                       fu.recommended_date, fu.status, fu.original_appointment_id
                FROM follow_up_recommendations fu
                WHERE fu.status IN ('RECOMMENDED', 'OVERDUE')
                  AND (
                    fu.recommended_date = ?
                    OR fu.recommended_date = ?
                    OR fu.recommended_date = ?
                    OR fu.status = 'OVERDUE'
                  )
                """, target.plusDays(3), target.plusDays(1), target);

        int sentCount = 0;
        for (var row : candidates) {
            long followUpId = ((Number) row.get("id")).longValue();
            long patientId = ((Number) row.get("patient_id")).longValue();
            long doctorId = ((Number) row.get("doctor_id")).longValue();
            long hospitalId = ((Number) row.get("hospital_id")).longValue();
            long originalAppointmentId = ((Number) row.get("original_appointment_id")).longValue();
            LocalDate recDate = ((java.sql.Date) row.get("recommended_date")).toLocalDate();
            String status = String.valueOf(row.get("status"));

            String kind;
            if ("OVERDUE".equals(status) || recDate.isBefore(target)) {
                kind = "OVERDUE";
            } else if (recDate.equals(target)) {
                kind = "DUE_TODAY";
            } else if (recDate.equals(target.plusDays(1))) {
                kind = "BEFORE_1_DAY";
            } else if (recDate.equals(target.plusDays(3))) {
                kind = "BEFORE_3_DAYS";
            } else {
                continue;
            }
            sentCount += dispatchReminderForFollowUp(
                    followUpId, patientId, doctorId, hospitalId, recDate, kind, originalAppointmentId);
        }
        return sentCount;
    }

    private int dispatchReminderForFollowUp(
            long followUpId,
            long patientId,
            long doctorId,
            long hospitalId,
            LocalDate recommendedDate,
            String reminderKind,
            long appointmentId) {
        List<Long> recipients = authorizedReminderRecipients(patientId);
        if (recipients.isEmpty()) {
            return 0;
        }
        String doctorName = db.queryForList("SELECT full_name FROM doctors WHERE id = ?", String.class, doctorId)
                .stream().findFirst().orElse("your doctor");
        String hospitalName = db.queryForList("SELECT name FROM hospitals WHERE id = ?", String.class, hospitalId)
                .stream().findFirst().orElse("your hospital");

        // Privacy-safe copy: avoid exposing confidential diagnosis or medications in notifications.
        String subject = switch (reminderKind) {
            case "RECOMMENDED" -> "Follow-up visit recommended";
            case "BEFORE_3_DAYS" -> "Follow-up reminder (in 3 days)";
            case "BEFORE_1_DAY" -> "Follow-up reminder (tomorrow)";
            case "DUE_TODAY" -> "Follow-up recommended today";
            default -> "Follow-up visit overdue";
        };
        String body = switch (reminderKind) {
            case "RECOMMENDED" -> doctorName + " at " + hospitalName + " recommended a follow-up visit on "
                    + recommendedDate + ". Open My Health Records to review or book an appointment.";
            case "BEFORE_3_DAYS" -> "Your recommended follow-up with " + doctorName + " at " + hospitalName
                    + " is in 3 days (" + recommendedDate + "). Book an appointment in My Health Records if needed.";
            case "BEFORE_1_DAY" -> "Reminder: Your recommended follow-up with " + doctorName + " at " + hospitalName
                    + " is tomorrow (" + recommendedDate + ").";
            case "DUE_TODAY" -> "Your recommended follow-up with " + doctorName + " at " + hospitalName
                    + " is due today (" + recommendedDate + "). Open My Health Records to book a visit.";
            default -> "A follow-up visit with " + doctorName + " at " + hospitalName
                    + " recommended for " + recommendedDate + " is overdue. Open My Health Records to schedule.";
        };

        int sent = 0;
        for (long recipientUserId : recipients) {
            var claimed = db.queryForList("""
                    INSERT INTO follow_up_reminders (
                        follow_up_id, recipient_user_id, reminder_kind, scheduled_for
                    ) VALUES (?, ?, ?, ?)
                    ON CONFLICT (follow_up_id, recipient_user_id, reminder_kind) DO NOTHING
                    RETURNING id
                    """, Long.class, followUpId, recipientUserId, reminderKind, today());
            if (claimed.isEmpty()) {
                continue;
            }
            long reminderId = claimed.getFirst();

            Notification notice = new Notification();
            notice.setChannel(NotificationChannel.IN_APP);
            notice.setStatus(NotificationStatus.DELIVERED);
            notice.setRecipientAddress("user:" + recipientUserId);
            notice.setNotificationType("FOLLOW_UP_" + reminderKind);
            notice.setSubject(subject);
            notice.setMessageBody(body);
            Notification savedNotice = notifications.createNotification(notice, recipientUserId, appointmentId);

            boolean mailSent = tryOptionalReminderEmail(recipientUserId, subject, body);
            db.update("UPDATE follow_up_reminders SET notification_id = ?, email_sent = ? WHERE id = ?",
                    savedNotice.getId(), mailSent, reminderId);

            live.notifyPatientUser(recipientUserId);
            sent++;
        }
        return sent;
    }

    private List<Long> authorizedReminderRecipients(long patientId) {
        List<Long> raw = db.queryForList("""
                SELECT p.user_id FROM patients p JOIN users u ON u.id = p.user_id
                WHERE p.id = ? AND u.is_active
                UNION
                SELECT fm.owner_user_id FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                JOIN users u ON u.id = fm.owner_user_id
                WHERE fm.patient_id = ? AND fm.consent_status = 'GRANTED' AND u.is_active
                  AND (fm.share_medical_history = TRUE
                       OR (p.user_id IS NULL AND NOT p.has_account AND fm.is_guardian = TRUE AND p.identity_verified AND p.date_of_birth > (now() at time zone 'Asia/Kolkata')::date-interval '18 years'))
                """, Long.class, patientId, patientId);
        return new ArrayList<>(raw);
    }

    private void notifyPatientAndBooker(long patientId) {
        List<Long> users = db.queryForList("""
                SELECT user_id FROM patients WHERE id = ? AND user_id IS NOT NULL
                UNION
                SELECT owner_user_id FROM family_members
                WHERE patient_id = ? AND consent_status = 'GRANTED'
                """, Long.class, patientId, patientId);
        for (long uid : users) {
            live.notifyPatientUser(uid);
        }
    }

    private boolean tryOptionalReminderEmail(long userId, String subject, String body) {
        if (emailService == null) {
            return false;
        }
        try {
            String email = db.queryForList("""
                    SELECT email FROM users WHERE id = ? AND is_active AND email_verified_at IS NOT NULL
                    """, String.class, userId).stream().findFirst().orElse(null);
            if (email == null || email.endsWith(".test")) {
                return false;
            }
            return emailService.send(EmailTemplates.notice(email, subject, body, "Open My Health Records", appBaseUrl + FOLLOW_UP_WEB_PATH));
        } catch (RuntimeException ignored) {
            // Email failure must never block reminders, consultations, or bookings.
            return false;
        }
    }
}

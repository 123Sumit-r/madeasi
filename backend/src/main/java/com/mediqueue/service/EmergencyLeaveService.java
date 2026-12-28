package com.mediqueue.service;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.dto.PatientUpdateRequest;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.*;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.AppointmentRepository;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.mediqueue.dto.DoctorSchedule.ZONE;
import static com.mediqueue.entity.enums.AppointmentStatus.*;

@Service
@Profile("local & !beta")
@Transactional(readOnly = true)
public class EmergencyLeaveService {
    @org.springframework.beans.factory.annotation.Autowired
    private LiveUpdates live;
    private final JdbcTemplate db;
    private final DoctorCalendar calendar;
    private final AppointmentRepository visits;
    private final NotificationService notifications;
    private final QueueAlerts alerts;

    public EmergencyLeaveService(JdbcTemplate db, DoctorCalendar calendar, AppointmentRepository visits,
                                 NotificationService notifications, QueueAlerts alerts) {
        this.alerts=alerts;
        this.db = db;
        this.calendar = calendar;
        this.visits = visits;
        this.notifications = notifications;
    }

    public record Visit(long id, int token, LocalTime time, AppointmentStatus status) {
        static Visit from(Appointment a) {
            return new Visit(a.getId(), a.getTokenNumber() == null ? 0 : a.getTokenNumber(), a.getSlotTime(), a.getStatus());
        }
    }

    public record Request(@NotNull LocalDate date, LocalTime start, LocalTime end,
                          @Size(max=500) @Pattern(regexp=PatientUpdateRequest.NOTES) String reason,
                          List<Visit> expected) {
        @JsonAnySetter public void reject(String name, Object value) {
            throw new IllegalArgumentException("Unexpected leave field");
        }
        @Override public String toString() { return "Emergency leave [private]"; }

        DoctorCalendar.Closure period(LocalDateTime now) {
            if (date.isBefore(now.toLocalDate()) || date.getYear() > 9999)
                throw new InvalidOperationException("Select today or a future date.");
            if (start != null || end != null) {
                if (start == null || end == null || !start.isBefore(end)
                        || start.getSecond() + end.getSecond() + start.getNano() + end.getNano() != 0
                        || !date.atTime(end).isAfter(now))
                    throw new InvalidOperationException("Use whole minutes and choose an end after the start and current time.");
            }
            return new DoctorCalendar.Closure(date, start, end);
        }
    }

    public record Leave(long id, LocalDate date, LocalTime start, LocalTime end, long affected) {}

    public List<Leave> active(long doctorId) {
        var now = LocalDateTime.now(ZONE);
        return db.query("""
                select l.id, l.leave_date, l.starts_at, l.ends_at, count(v.appointment_id)
                from doctor_emergency_leave l left join emergency_leave_visits v
                  on l.id=v.leave_id and v.resolved_at is null
                where l.doctor_id=? and withdrawn_at is null and
                  (leave_date>? or (leave_date=? and (ends_at is null or ends_at>?)))
                group by l.id order by leave_date, starts_at
                """, (rs,i) -> new Leave(rs.getLong(1),rs.getObject(2,LocalDate.class),
                rs.getObject(3,LocalTime.class),rs.getObject(4,LocalTime.class),rs.getLong(5)),
                doctorId,now.toLocalDate(),now.toLocalDate(),now.toLocalTime());
    }

    private List<Appointment> affected(Doctor doctor, Request request) {
        var period = request.period(LocalDateTime.now(ZONE));
        for (var existing : calendar.closures(doctor.getId(), request.date)) {
            if (existing.start() == null || request.start == null ||
                    (request.start.isBefore(existing.end()) && request.end.isAfter(existing.start())))
                throw new DuplicateResourceException("Emergency leave already covers this period.");
        }
        var hours = calendar.read(doctor.getId()).hours(request.date);
        var affected = visits.findByHospitalIdAndDoctorIdAndAppointmentDateOrderBySlotTimeAsc(
                doctor.getHospital().getId(), doctor.getId(), request.date).stream()
                .filter(a -> a.getStatus() == CONFIRMED || a.getStatus() == BOOKED
                        || a.getStatus() == CHECKED_IN || a.getStatus() == WAITING
                        || a.getStatus() == CALLED || a.getStatus() == EMERGENCY_LEAVE)
                .filter(a -> period.overlaps(a.getSlotTime(), hours == null ? 30 : hours.minutes()))
                .sorted(Comparator.comparing(Appointment::getSlotTime, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Appointment::getId)).toList();
        if (affected.stream().anyMatch(a -> a.getStatus() == EMERGENCY_LEAVE))
            throw new DuplicateResourceException("A visit in this period already overlaps another emergency leave.");
        return affected;
    }

    public List<Visit> preview(Doctor doctor, Request request) {
        return affected(doctor, request).stream().map(Visit::from).toList();
    }

    @Transactional
    public void confirm(Doctor doctor, Request request) {
        calendar.lockDoctor(doctor.getId());
        calendar.recordActor();
        var affected = affected(doctor, request);
        if (!affected.stream().map(Visit::from).toList().equals(request.expected))
            throw new DuplicateResourceException("Appointments have changed. Preview again before confirming.");
        var id = db.queryForObject("""
                insert into doctor_emergency_leave(doctor_id,leave_date,starts_at,ends_at,private_reason)
                values (?,?,?,?,nullif(?,'')) returning id
                """, Long.class, doctor.getId(), request.date, request.start, request.end, request.reason);
        for (var visit : affected) {
            db.update("""
                    insert into emergency_leave_visits(leave_id,appointment_id,original_slot,prior_status)
                    values (?,?,?,?)
                    """, id, visit.getId(), visit.getSlotTime(), visit.getStatus().name());
            visit.setStatus(EMERGENCY_LEAVE);
            notifyPatient(doctor, visit, false);
        }
        live.doctor(doctor.getId(), request.date(), true);
    }

    @Transactional
    public void withdraw(Doctor doctor, long id) {
        calendar.lockDoctor(doctor.getId());
        calendar.recordActor();
        var leave = active(doctor.getId()).stream().filter(l -> l.id == id).findFirst()
                .orElseThrow(() -> new InvalidOperationException("No active emergency leave found for this account."));
        db.update("update doctor_emergency_leave set withdrawn_at=now() where id=? and doctor_id=?", id, doctor.getId());
        var previous = new HashMap<Long,AppointmentStatus>();
        db.query("""
                select appointment_id,prior_status from emergency_leave_visits
                where leave_id=? and resolved_at is null
                """, rs -> { previous.put(rs.getLong(1), AppointmentStatus.valueOf(rs.getString(2))); }, id);
        for (var visit : visits.findAllById(previous.keySet())) {
            if (visit.getStatus() != EMERGENCY_LEAVE || !visit.getDoctor().getId().equals(doctor.getId()))
                throw new DuplicateResourceException("Appointment status has changed. Refresh before withdrawing.");
            // The active-slot index kept this reservation occupied throughout leave.
            db.queryForList("select ref from billing_orders where appointment_id=? for update",visit.getId());
            if(db.queryForObject("""
                select exists(select from billing_refunds f join billing_orders b on b.ref=f.ref
                    where b.appointment_id=? and f.state<>'FAILED')
                """,Boolean.class,visit.getId()))
                throw new InvalidOperationException("An affected visit requires hospital review before restoration.");
            db.update("update billing_orders set review=null where appointment_id=? and review='EMERGENCY_LEAVE'",visit.getId());
            var prior=previous.get(visit.getId());
            visit.setStatus(prior==CALLED ? WAITING : prior);
            calendar.resolveVisit(visit.getId());
            notifyPatient(doctor, visit, true);
        }
        live.doctor(doctor.getId(), leave.date(), true);
    }

    private void notifyPatient(Doctor doctor, Appointment visit, boolean restored) {
        boolean mail=Boolean.TRUE.equals(db.queryForObject("""
                select exists(select 1 from hospital_operational_policies
                    where hospital_id=? and queue_settings->>'email'='true')
                """,Boolean.class,visit.getHospital().getId()));
        for(long recipient:alerts.recipients(visit.getId())) {
            notifyRecipient(doctor,visit,restored,recipient);
            if(mail) alerts.requestMail(recipient);
        }
    }

    private void notifyRecipient(Doctor doctor,Appointment visit,boolean restored,long recipient) {
        var notice = new Notification();
        notice.setChannel(NotificationChannel.IN_APP);
        notice.setRecipientAddress("in-app");
        notice.setNotificationType(restored ? "EMERGENCY_WITHDRAWN" : "EMERGENCY_LEAVE");
        notice.setSubject(restored ? "Emergency leave withdrawn" : "Emergency leave · appointment affected");
        notice.setMessageBody(doctor.getFullName() + " · " + visit.getAppointmentDate()
                + (visit.getSlotTime() == null ? "" : " at " + visit.getSlotTime() + " IST")
                + (restored ? ". Your original appointment was restored."
                : ". The doctor declared emergency leave. Check My Appointments to reschedule or cancel."));
        notice.setStatus(NotificationStatus.DELIVERED);
        notice.setSentAt(OffsetDateTime.now());
        notifications.createNotification(notice, recipient, visit.getId());
    }
}

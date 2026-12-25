package com.mediqueue.controller;

import com.mediqueue.dto.AppointmentResponse;
import com.mediqueue.dto.NotificationResponse;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.NotificationRepository;
import com.mediqueue.repository.UserRepository;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import org.springframework.web.bind.annotation.RequestParam;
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

    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.JdbcTemplate db;

    public record Position(long appointment, int position, boolean paused) {}
    public record Provider(String doctor, String specialization, String hospital,
                           Integer grace, Integer cutoff, boolean allowLate) {}
    public record VisitMeta(long appointment, long patientId, String patientName, String patientHealthId,
                            String relationship, String bookerName, boolean isFamilyBooking, boolean identityVerified) {}
    public record Updates(List<AppointmentResponse> affected, List<NotificationResponse> notices,
                          List<AppointmentResponse> appointments, List<Position> positions,
                          List<AppointmentResponse> upcoming, List<AppointmentResponse> history,
                          int historyPages, Map<Long,Provider> providers, Long unread,
                          Map<Long,VisitMeta> meta) {}

    @GetMapping("/api/v1/patients/me/emergency-updates")
    @PreAuthorize("hasRole('PATIENT')")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResponseEntity<Updates> updates(Principal principal, @RequestParam(defaultValue="0") int page) {
        if (page < 0 || page > 100000)
            throw new com.mediqueue.exception.InvalidOperationException("Choose a valid history page.");
        var user = users.findByEmailIgnoreCase(principal.getName())
                .orElseThrow(() -> new AccessDeniedException("Patient account required"));
        var today = java.time.LocalDate.now(com.mediqueue.dto.DoctorSchedule.ZONE);
        var active = List.of(AppointmentStatus.WAITING, AppointmentStatus.BOOKED, AppointmentStatus.IN_CONSULTATION,
                AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN, AppointmentStatus.CALLED, AppointmentStatus.CONSULTATION_COMPLETED);
        var upcoming = appointments.upcoming(user.getId(), today, active);
        var history = appointments.history(user.getId(), today, active,
                org.springframework.data.domain.PageRequest.of(page, 15));
        var providers = new HashMap<Long,Provider>();
        var meta = new HashMap<Long,VisitMeta>();
        var bookerNames = new HashMap<Long,String>();
        var visits = java.util.stream.Stream.concat(upcoming.stream(), history.stream()).map(a -> {
            providers.computeIfAbsent(a.getDoctor().getId(), key -> db.queryForObject("""
                select late_arrival_grace_mins,no_show_cutoff_mins,coalesce(allow_late_check_in,true)
                from hospitals h left join hospital_operational_policies p on p.hospital_id=h.id where h.id=?
                """,(r,i)->new Provider(a.getDoctor().getFullName(),a.getDoctor().getSpecialization(),a.getHospital().getName(),
                    (Integer)r.getObject(1),(Integer)r.getObject(2),r.getBoolean(3)),a.getHospital().getId()));
            var p = a.getPatient();
            Long bookerId = a.getBookedByUserId();
            String bookerName = null;
            if (bookerId != null) {
                bookerName = bookerNames.computeIfAbsent(bookerId, uid -> db.queryForList("""
                    select coalesce(bp.full_name, bu.email)
                    from users bu left join patients bp on bp.user_id=bu.id
                    where bu.id=?
                    """, String.class, uid).stream().findFirst().orElse("Account holder"));
            } else if (p != null) {
                bookerName = p.getFullName();
            }
            if (p != null) {
                meta.put(a.getId(), new VisitMeta(
                        a.getId(),
                        p.getId(),
                        p.getFullName(),
                        p.getMadeasiHealthId(),
                        a.getFamilyRelationship(),
                        bookerName,
                        bookerId != null,
                        Boolean.TRUE.equals(p.getIdentityVerified())));
            }
            return AppointmentResponse.from(a);
        }).toList();
        var current = visits.subList(0, upcoming.size());
        var affected = current.stream().filter(a -> a.status() == AppointmentStatus.EMERGENCY_LEAVE).toList();
        var notices = notifications.findByUserIdAndNotificationTypeInOrderByCreatedAtDesc(user.getId(),
                List.of("EMERGENCY_LEAVE", "EMERGENCY_WITHDRAWN", "HISTORY_REQUEST", "VISIT_COMPLETED",
                        "VISIT_FOLLOW_UP", "VISIT_AMENDED", "RX_ISSUED", "RX_REVISED", "RX_CANCELLED",
                        "FAMILY_LINK_REQUEST", "FAMILY_LINK_APPROVED",
                        "FOLLOW_UP_RECOMMENDED", "FOLLOW_UP_BEFORE_3_DAYS", "FOLLOW_UP_BEFORE_1_DAY",
                        "FOLLOW_UP_DUE_TODAY", "FOLLOW_UP_OVERDUE"));
        var unread = db.queryForObject("select count(*) from notifications where user_id=? and read_at is null",
                Long.class, user.getId());
        // Rank only today's relevant queues. The final projection is scoped to the signed-in patient.
        var positions = db.query("""
                with ranked as (
                    select a.id, coalesce(a.booked_by_user_id,p.user_id)=? or p.user_id=? as mine, d.queue_paused_on=a.appointment_date as paused,
                        row_number() over (partition by a.doctor_id order by a.priority_level,a.token_number) as pos
                    from appointments a join patients p on p.id=a.patient_id
                    left join doctor_profile_details d on d.doctor_id=a.doctor_id
                    where a.appointment_date=? and a.status='WAITING' and a.checked_in_at is not null
                ) select id,pos,paused from ranked where mine
                """, (rs,i) -> new Position(rs.getLong(1), rs.getInt(2), rs.getBoolean(3)),
                user.getId(), user.getId(), today);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Updates(
                affected,
                notices.stream().map(NotificationResponse::from).toList(),
                visits, positions, current, visits.subList(upcoming.size(), visits.size()),
                history.getTotalPages(), providers, unread, meta));
    }
}

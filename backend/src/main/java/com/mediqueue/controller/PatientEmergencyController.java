package com.mediqueue.controller;

import com.mediqueue.dto.AppointmentResponse;
import com.mediqueue.dto.NotificationResponse;
import com.mediqueue.service.QueueBoard;
import java.time.OffsetDateTime;
import static com.mediqueue.dto.DoctorSchedule.ZONE;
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

    @org.springframework.beans.factory.annotation.Autowired private QueueBoard board;

    public record Travel(@jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(1440)
                         @jakarta.validation.constraints.Digits(integer=4,fraction=0) java.math.BigDecimal minutes) {}

    @org.springframework.web.bind.annotation.PutMapping("/api/v1/patients/me/queue/{id}/travel")
    @PreAuthorize("hasRole('PATIENT')")
    public void travel(Principal principal,@org.springframework.web.bind.annotation.PathVariable long id,
            @jakarta.validation.Valid @org.springframework.web.bind.annotation.RequestBody Travel travel) {
        board.travel(principal.getName(),id,travel.minutes()==null?null:travel.minutes().intValueExact());
    }
    public record Provider(String doctor, String specialization, String hospital,
                           Integer grace, Integer cutoff, boolean allowLate, Integer arrivalBuffer,
                           String address, String phone) {}
    public record VisitMeta(long appointment, long patientId, String patientName, String patientHealthId,
                            String relationship, String bookerName, boolean isFamilyBooking, boolean identityVerified) {}
    public record Updates(List<AppointmentResponse> affected, List<NotificationResponse> notices,
                          List<AppointmentResponse> appointments, List<QueueBoard.View> positions,
                          List<QueueBoard.Plan> scheduled, OffsetDateTime serverTime, OffsetDateTime nextClinicDay,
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
        var now = OffsetDateTime.now(ZONE);
        var today = now.toLocalDate();
        var active = List.of(AppointmentStatus.WAITING, AppointmentStatus.BOOKED, AppointmentStatus.IN_CONSULTATION,
                AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN, AppointmentStatus.CALLED, AppointmentStatus.CONSULTATION_COMPLETED);
        var upcoming = appointments.upcoming(user.getId(), today, active);
        var history = appointments.history(user.getId(), today, active,
                org.springframework.data.domain.PageRequest.of(page, 15));
        var providers = new HashMap<Long,Provider>();
        var meta = new HashMap<Long,VisitMeta>();
        var visits = java.util.stream.Stream.concat(upcoming.stream(), history.stream())
                .map(AppointmentResponse::from).toList();
        // Restrict the bulk read to the already-authorized page in this same snapshot.
        if (!visits.isEmpty()) {
            var ids=visits.stream().map(AppointmentResponse::id).toList();
            new org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate(db).query("""
                select a.id,a.doctor_id,d.full_name as doctor,d.specialization,h.name as hospital,
                       op.late_arrival_grace_mins as grace,op.no_show_cutoff_mins as cutoff,
                       coalesce(op.allow_late_check_in,true) as allow_late,
                       (op.queue_settings->>'arrivalBuffer')::int as buffer,
                       concat_ws(', ',h.address_line,nullif(h.locality,''),h.city,h.state,h.pincode) as address,h.phone,
                       p.id as patient_id,p.full_name,p.madeasi_health_id,p.identity_verified,
                       a.family_relationship,a.booked_by_user_id is not null as family,
                       case when a.booked_by_user_id is null then p.full_name
                            else coalesce(bp.full_name,bu.email,'Account holder') end as booker
                from appointments a join doctors d on d.id=a.doctor_id
                join patients p on p.id=a.patient_id join hospitals h on h.id=a.hospital_id
                left join hospital_operational_policies op on op.hospital_id=h.id
                left join users bu on bu.id=a.booked_by_user_id
                left join patients bp on bp.user_id=bu.id
                where a.id in (:ids)
                """,Map.of("ids",ids),r -> {
                long id=r.getLong("id");
                providers.putIfAbsent(r.getLong("doctor_id"),new Provider(r.getString("doctor"),r.getString("specialization"),
                        r.getString("hospital"),(Integer)r.getObject("grace"),(Integer)r.getObject("cutoff"),
                        r.getBoolean("allow_late"),(Integer)r.getObject("buffer"),r.getString("address"),r.getString("phone")));
                meta.put(id,new VisitMeta(id,r.getLong("patient_id"),r.getString("full_name"),r.getString("madeasi_health_id"),
                        r.getString("family_relationship"),r.getString("booker"),r.getBoolean("family"),r.getBoolean("identity_verified")));
            });
        }
        var current = visits.subList(0, upcoming.size());
        var affected = current.stream().filter(a -> a.status() == AppointmentStatus.EMERGENCY_LEAVE).toList();
        var notices = notifications.findByUserIdAndNotificationTypeInOrderByCreatedAtDesc(user.getId(),
                List.of("QUEUE_UPDATE","QUEUE_CONFIRMED","QUEUE_APPROACHING","QUEUE_ARRIVAL","QUEUE_DELAY",
                        "QUEUE_CHECKED_IN","QUEUE_CALLED","QUEUE_CANCELLED","QUEUE_SKIPPED","QUEUE_NO_SHOW","QUEUE_MOVED",
                        "EMERGENCY_LEAVE", "EMERGENCY_WITHDRAWN", "HISTORY_REQUEST", "VISIT_COMPLETED",
                        "VISIT_FOLLOW_UP", "VISIT_AMENDED", "RX_ISSUED", "RX_REVISED", "RX_CANCELLED",
                        "FAMILY_LINK_REQUEST", "FAMILY_LINK_APPROVED",
                        "FOLLOW_UP_RECOMMENDED", "FOLLOW_UP_BEFORE_3_DAYS", "FOLLOW_UP_BEFORE_1_DAY",
                        "FOLLOW_UP_DUE_TODAY", "FOLLOW_UP_OVERDUE", "FOLLOW_UP_READY", "FOLLOW_UP_BOOKED",
                        "LAB_ORDER","LAB_DELAY","LAB_REGISTERED","LAB_SAMPLE_COLLECTED","LAB_IN_PROGRESS",
                        "LAB_ESTIMATE","LAB_CANCELLED","LAB_RELEASED","LAB_REVISED"));
        var unread = db.queryForObject("select count(*) from notifications where user_id=? and read_at is null",
                Long.class, user.getId());
        var positions = board.personal(upcoming,today);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Updates(
                affected,
                notices.stream().map(NotificationResponse::from).toList(),
                visits, positions, board.scheduled(upcoming,today), now,
                today.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime(),
                current, visits.subList(upcoming.size(), visits.size()),
                history.getTotalPages(), providers, unread, meta));
    }
}

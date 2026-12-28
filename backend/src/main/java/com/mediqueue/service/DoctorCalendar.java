package com.mediqueue.service;

import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.AppointmentRepository;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import static com.mediqueue.dto.DoctorSchedule.ZONE;

@Service
@Profile("local & !beta")
public class DoctorCalendar {
    @org.springframework.beans.factory.annotation.Autowired
    private LiveUpdates live;
    private final JdbcTemplate db;
    private final AppointmentRepository appointments;
    private final JsonMapper json;

    public DoctorCalendar(JdbcTemplate db, AppointmentRepository appointments, JsonMapper json) {
        this.db = db;
        this.appointments = appointments;
        this.json = json;
    }

    public boolean queuePaused(long doctorId, LocalDate date) {
        return Boolean.TRUE.equals(db.queryForObject("""
                select exists(select 1 from doctor_profile_details where doctor_id=? and queue_paused_on=?)
                """, Boolean.class, doctorId, date));
    }

    @Transactional
    public void pauseQueue(long doctorId, boolean paused) {
        lockDoctor(doctorId);
        var today = LocalDate.now(ZONE);
        db.update("""
                insert into doctor_profile_details(doctor_id,queue_paused_on) values (?,?)
                on conflict (doctor_id) do update set queue_paused_on=excluded.queue_paused_on
                """, doctorId, paused ? today : null);
        live.doctor(doctorId, today, false);
        db.update("""
                insert into audit_logs(actor_user_id,target_table,target_record_id,action,details_json)
                select user_id,'doctors',id,'UPDATE',jsonb_build_object('event',cast(? as text))
                from doctors where id=?
                """,paused?"Doctor paused queue":"Doctor resumed queue",doctorId);
    }

    public DoctorSchedule read(long doctorId) {
        var rows = db.query("select schedule from doctor_profile_details where doctor_id=? and schedule is not null",
                (rs, i) -> json.readValue(rs.getString(1), DoctorSchedule.class), doctorId);
        if (!rows.isEmpty()) return rows.getFirst();
        var base=DoctorSchedule.defaults();
        var configured=db.queryForList("""
            select (p.queue_settings->>'defaultMinutes')::int from doctors d
            join hospital_operational_policies p on p.hospital_id=d.hospital_id
            where d.id=? and p.queue_settings->>'defaultMinutes' is not null
            """,Integer.class,doctorId);
        if(configured.isEmpty()) return base;
        return new DoctorSchedule(0,base.types(),base.week().stream().map(w->new DoctorSchedule.Weekday(
                w.day(),new DoctorSchedule.Hours(w.hours().start(),w.hours().end(),configured.getFirst(),List.of()))).toList(),List.of());
    }

    // Called after checkBooking/lockVisit owns the doctor's lock. Retired numbers stay reserved.
    public void issueToken(Appointment a,long hospital,long doctor,LocalDate day) {
        if(a.getQueueToken()!=null) return;
        if(a.getTokenNumber()==null) {
            a.setTokenNumber(db.queryForObject("""
                select greatest(
                    (select max(token_number) from appointments where hospital_id=? and doctor_id=? and appointment_date=?),
                    (select max(token_number) from queue_history where hospital_id=? and doctor_id=? and service_date=?),0)+1
                """,Integer.class,hospital,doctor,day,hospital,doctor,day));
        }
        a.setQueueToken(String.format(Locale.ROOT,"T-%03d",a.getTokenNumber()));
    }

    // All sites use the same ordered locks for bookings, calendar changes and activation.
    void lockSites(long id) {
        db.queryForList("""
                select id from doctors where user_id=(select user_id from doctors where id=?)
                order by id for update
                """,Long.class,id);
    }

    static boolean overlap(DoctorSchedule.Hours a,DoctorSchedule.Hours b) {
        return a!=null && b!=null && a.start().isBefore(b.end()) && b.start().isBefore(a.end());
    }

    static boolean conflicts(DoctorSchedule left,DoctorSchedule right) {
        for (var a:left.week()) for (var b:right.week())
            if (a.day()==b.day() && overlap(a.hours(),b.hours())) return true;
        return java.util.stream.Stream.concat(left.dates().stream(),right.dates().stream())
                .map(DoctorSchedule.ExceptionDay::date).filter(date->!date.isBefore(LocalDate.now(ZONE)))
                .anyMatch(date->overlap(left.hours(date),right.hours(date)));
    }

    void checkSites(long id,DoctorSchedule proposed) {
        for (var site:db.queryForList("""
                select id,association_status from doctors where user_id=(select user_id from doctors where id=?)
                and id<>? and association_status<>'REJECTED'
                """,id,id)) {
            long other=(long)site.get("id");
            var schedule=read(other);
            if ("ACTIVE".equals(site.get("association_status")) && conflicts(proposed,schedule))
                throw new DuplicateResourceException("Working hours overlap another hospital.");
            // Inactive listings can still have confirmed visits.
            for (var visit:appointments.findByDoctorIdAndAppointmentDateGreaterThanEqualAndStatusIn(other,
                    LocalDate.now(ZONE),List.of(AppointmentStatus.CONFIRMED,AppointmentStatus.BOOKED,
                    AppointmentStatus.CHECKED_IN,AppointmentStatus.WAITING,AppointmentStatus.CALLED,
                    AppointmentStatus.IN_CONSULTATION,AppointmentStatus.CONSULTATION_COMPLETED,
                    AppointmentStatus.EMERGENCY_LEAVE))) {
                var date=visit.getAppointmentDate();
                var hours=proposed.hours(date);
                if (hours==null) continue;
                var time=visit.getSlotTime();
                if (time==null || schedule.hours(date)==null ||
                        new Closure(date,hours.start(),hours.end()).overlaps(time,schedule.hours(date).minutes()))
                    throw new DuplicateResourceException("A visit at another hospital conflicts on "+date);
            }
        }
    }

    // Even a doctor without a schedule row has this lock. Read the rules only after acquiring it.
    boolean lockDoctor(long doctorId) {
        lockSites(doctorId);
        return Boolean.TRUE.equals(db.queryForObject("select is_available from doctors where id=? for update",
                Boolean.class, doctorId));
    }

    // Serialize moves, cancellations and queue changes before Hibernate loads a mutable appointment.
    public void lockVisit(long id) {
        // Same lock order as emergency leave confirmation and withdrawal.
        db.queryForList("select id from doctors where user_id=(select d.user_id from doctors d join appointments a on a.doctor_id=d.id where a.id=?) order by id for update",
                Long.class, id);
        db.queryForList("select id from appointments where id=? for update", Long.class, id);
        recordActor();
    }

    void recordActor() {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth!=null) db.queryForList("""
                select set_config('madeasi.actor',id::text,true) from users
                where lower(email)=lower(?) and is_active
                """,String.class,auth.getName());
    }

    public void resolveVisit(long id) {
        db.update("update emergency_leave_visits set resolved_at=now() where appointment_id=? and resolved_at is null", id);
    }

    public record Closure(LocalDate date, LocalTime start, LocalTime end) {
        public boolean overlaps(LocalTime time, int minutes) {
            if (start == null) return true;
            return time != null && time.isBefore(end) && time.toSecondOfDay() + minutes * 60 > start.toSecondOfDay();
        }
    }

    public List<Closure> closures(long doctorId, LocalDate date) {
        return db.query("""
                select starts_at, ends_at from doctor_emergency_leave
                where doctor_id=? and leave_date=? and withdrawn_at is null
                """, (rs,i) -> new Closure(date, rs.getObject(1,LocalTime.class), rs.getObject(2,LocalTime.class)),
                doctorId, date);
    }

    // Apply closures in memory. The doctor's base rules and ordinary exceptions survive withdrawal.
    static DoctorSchedule effective(DoctorSchedule base, List<Closure> closures) {
        if (closures.isEmpty()) return base;
        var dates = new HashMap<LocalDate, DoctorSchedule.ExceptionDay>();
        base.dates().forEach(d -> dates.put(d.date(), d));
        for (var c : closures) {
            if (c.start == null) {
                dates.put(c.date, new DoctorSchedule.ExceptionDay(c.date, DoctorSchedule.Kind.LEAVE, null));
            } else {
                var hours = dates.containsKey(c.date) ? dates.get(c.date).hours() : base.hours(c.date);
                if (hours == null) continue;
                var breaks = new ArrayList<>(hours.breaks());
                breaks.add(new DoctorSchedule.Pause(c.start, c.end));
                dates.put(c.date, new DoctorSchedule.ExceptionDay(c.date, DoctorSchedule.Kind.CUSTOM,
                        new DoctorSchedule.Hours(hours.start(), hours.end(), hours.minutes(), breaks)));
            }
        }
        return new DoctorSchedule(base.revision(), base.types(), base.week(), List.copyOf(dates.values()));
    }

    public void checkBooking(long doctorId, long hospitalId, Appointment appointment, LocalDate date, LocalTime time) {
        if (!lockDoctor(doctorId)) throw new InvalidOperationException("Doctor is unavailable.");
        // Keep the registration active until commit, including on a reschedule.
        if (db.queryForList("""
                select d.id from doctors d join users u on u.id=d.user_id
                join hospitals h on h.id=d.hospital_id
                where d.id=? and h.id=? and u.is_active and h.is_active
                for share of u,h
                """, Long.class, doctorId, hospitalId).isEmpty())
            throw new InvalidOperationException("Doctor or hospital is no longer active.");
        requireListed(doctorId);
        var periods = closures(doctorId, date);
        var schedule = effective(read(doctorId), periods);
        var hours = schedule.hours(date);
        if (!schedule.types().contains(appointment.getAppointmentType()))
            throw new InvalidOperationException("This visit type is no longer offered.");
        if (hours == null) throw new InvalidOperationException("Doctor is unavailable on " + date);
        if (time == null) {
            if (Boolean.TRUE.equals(db.queryForObject("""
                    select exists(select from doctors d join doctor_applications a on a.user_id=d.user_id where d.id=?)
                    """,Boolean.class,doctorId))) throw new InvalidOperationException("Choose an available slot.");
            if (periods.stream().anyMatch(c -> c.overlaps(LocalTime.now(ZONE), 1)))
                throw new InvalidOperationException("Doctor is on emergency leave.");
            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || auth.getAuthorities().stream().noneMatch(a ->
                    Set.of("ROLE_SYSTEM_ADMIN", "ROLE_HOSPITAL_ADMIN").contains(a.getAuthority())))
                throw new InvalidOperationException("Choose an available slot.");
            return; // Staff can still register unscheduled walk-ins.
        }
        if (!date.atTime(time).isAfter(LocalDateTime.now(ZONE)) || !hours.accepts(time))
            throw new InvalidOperationException("This time is no longer available. Refresh slots and choose another time.");
    }

    @Transactional
    public DoctorSchedule save(long doctorId, DoctorSchedule proposed) {
        proposed.validate();
        lockDoctor(doctorId);
        checkSites(doctorId,proposed);
        var current = read(doctorId);
        if (current.revision() != proposed.revision())
            throw new DuplicateResourceException("Your schedule changed elsewhere. Reload before editing.");
        var now = LocalDateTime.now(ZONE);
        var active = appointments.findByDoctorIdAndAppointmentDateGreaterThanEqualAndStatusIn(
                doctorId, now.toLocalDate(), List.of(AppointmentStatus.CONFIRMED, AppointmentStatus.BOOKED,
                        AppointmentStatus.CHECKED_IN, AppointmentStatus.WAITING, AppointmentStatus.CALLED,
                        AppointmentStatus.IN_CONSULTATION, AppointmentStatus.CONSULTATION_COMPLETED,
                        AppointmentStatus.EMERGENCY_LEAVE));
        for (var visit : active) {
            var date = visit.getAppointmentDate();
            var time = visit.getSlotTime();
            var before = current.hours(date);
            var after = proposed.hours(date);
            if (time != null && before != null && !date.atTime(time).plusMinutes(before.minutes()).isAfter(now)) continue;
            if (!proposed.types().contains(visit.getAppointmentType()) || after == null
                    || (time != null && (!after.accepts(time) || before == null || before.minutes() != after.minutes()))) {
                throw new DuplicateResourceException("Schedule conflicts with a confirmed visit on " + date
                        + (time == null ? "" : " at " + time) + ". Keep its time, duration and visit type.");
            }
        }
        var next = new DoctorSchedule(current.revision() + 1, proposed.types(), proposed.week(), proposed.dates());
        db.update("""
                insert into doctor_profile_details(doctor_id, schedule) values (?, cast(? as jsonb))
                on conflict (doctor_id) do update set schedule = excluded.schedule
                """, doctorId, json.writeValueAsString(next));
        if (!next.week().isEmpty()) db.update("update doctors set avg_consultation_mins=? where id=?",
                next.week().getFirst().hours().minutes(),doctorId);
        live.doctor(doctorId, null, true);
        return next;
    }

    public record Slot(LocalTime time, String status) {}
    public record Day(LocalDate date, String label, List<Slot> slots) {}

    public Day day(Doctor doctor, DoctorSchedule schedule, LocalDate date) {
        var booked = appointments.findByHospitalIdAndDoctorIdAndAppointmentDateOrderBySlotTimeAsc(
                doctor.getHospital().getId(), doctor.getId(), date).stream()
                .filter(a -> a.getStatus() != AppointmentStatus.CANCELLED
                        && (a.getStatus() != AppointmentStatus.NO_SHOW || a.isHoldNoShowSlot())
                        && a.getStatus() != AppointmentStatus.RESCHEDULED
                        && a.getSlotTime() != null)
                .map(Appointment::getSlotTime).collect(Collectors.toSet());
        booked.addAll(db.query("select slot from billing_orders where doctor_id=? and visit_date=? and holding and expires_at>clock_timestamp()",
                (r,i)->r.getObject(1,LocalTime.class),doctor.getId(),date));
        return day(doctor.getIsAvailable(), effective(schedule, closures(doctor.getId(), date)), date, booked, LocalDateTime.now(ZONE));
    }

    private static Day day(boolean accepting, DoctorSchedule schedule, LocalDate date, Set<LocalTime> booked,
                           LocalDateTime now) {
        var hours = schedule.hours(date);
        var override = schedule.override(date);
        var times = new TreeSet<>(booked);
        if (hours != null) times.addAll(hours.slots());
        var slots = new ArrayList<Slot>();
        for (var time : times) {
            String status;
            if (booked.contains(time)) status = "Booked";
            else if (!accepting || !date.atTime(time).isAfter(now)) status = "Unavailable";
            else status = hours.accepts(time) ? "Available" : "Blocked";
            slots.add(new Slot(time, status));
        }
        String label = override != null ? override.kind().name() : hours == null ? "Off" : "Working";
        return new Day(date, label, slots);
    }

    public record DirectoryEntry(long id, String fullName, String specialization, String todayStatus, boolean emergency) {}
    public record PatientDay(LocalDate date, String status, LocalTime start, LocalTime end, List<LocalTime> available) {}
    public record PatientCalendar(List<DirectoryEntry> doctors, List<PatientDay> days, LocalDateTime next,
                                  List<AppointmentType> types, List<Closure> emergencies) {}

    // Project only open times. Never return the doctor's rules, booked visits or internal labels.
    static PatientDay patientDay(boolean accepting, DoctorSchedule schedule, LocalDate date,
                                 Set<LocalTime> booked, LocalDateTime now) {
        var day = day(accepting, schedule, date, booked, now);
        var hours = schedule.hours(date);
        var available = day.slots.stream().filter(s -> s.status.equals("Available")).map(Slot::time).toList();
        String status = "Unavailable";
        if (day.label.equals("LEAVE")) status = "On Leave";
        else if (day.label.equals("HOLIDAY")) status = "Holiday";
        else if (!available.isEmpty()) status = "Available";
        else if (accepting && hours != null && booked.stream().anyMatch(t ->
                date.atTime(t).isAfter(now) && hours.accepts(t))) status = "Fully Booked";
        return new PatientDay(date, status, hours == null ? null : hours.start(),
                hours == null ? null : hours.end(), available);
    }

    static LocalDateTime nextVisit(DoctorSchedule schedule, Map<LocalDate, Set<LocalTime>> booked, LocalDateTime now) {
        var today = now.toLocalDate();
        // A weekly pattern repeats after seven days. Only overrides and reserved times can delay it.
        var candidates = new TreeSet<LocalDate>();
        schedule.dates().stream().filter(d -> d.hours() != null && !d.date().isBefore(today))
                .forEach(d -> candidates.add(d.date()));
        for (var row : schedule.week()) {
            if (row.hours().slots().stream().noneMatch(row.hours()::accepts)) continue;
            var date = today.plusDays(Math.floorMod(row.day() - today.getDayOfWeek().getValue(), 7));
            while (date.equals(today) || booked.containsKey(date) || schedule.override(date) != null) {
                candidates.add(date);
                date = date.plusWeeks(1);
            }
            candidates.add(date);
        }
        for (var date : candidates) {
            var open = patientDay(true, schedule, date, booked.getOrDefault(date, Set.of()), now).available;
            if (!open.isEmpty()) return date.atTime(open.getFirst());
        }
        return null;
    }

    public void requireListed(long doctorId) {
        if (!Boolean.TRUE.equals(db.queryForObject("select exists(select 1 " + DiscoveryService.DOCTORS
                + " where d.id=? and " + DiscoveryService.HOSPITAL + ")", Boolean.class, doctorId)))
            throw new InvalidOperationException("This doctor is no longer listed.");
    }

    public PatientCalendar patientCalendar(long hospitalId, Long selected, LocalDate date) {
        var now = LocalDateTime.now(ZONE);
        var today = now.toLocalDate();
        if (date == null) date = today;
        if (date.isBefore(today) || date.getYear() > 9999)
            throw new InvalidOperationException("Choose today or a future date.");
        var first = date.minusDays(java.time.temporal.ChronoUnit.DAYS.between(today, date) % 7);
        // One bounded directory read and one occupancy read regardless of the number of doctors.
        var visits = new HashMap<Long, Map<LocalDate, Set<LocalTime>>>();
        db.query("""
                select doctor_id, appointment_date, slot_time from appointments
                where hospital_id=? and slot_time is not null and status not in ('CANCELLED','RESCHEDULED') and (status<>'NO_SHOW' or hold_no_show_slot)
                and (appointment_date=? or (doctor_id=? and appointment_date>?))
                union all select doctor_id,visit_date,slot from billing_orders where hospital_id=?
                  and holding and expires_at>clock_timestamp() and (visit_date=? or (doctor_id=? and visit_date>?))
                """, rs -> {
            visits.computeIfAbsent(rs.getLong(1), k -> new HashMap<>())
                    .computeIfAbsent(rs.getObject(2, LocalDate.class), k -> new HashSet<>())
                    .add(rs.getObject(3, LocalTime.class));
        }, hospitalId, today, selected, today,hospitalId,today,selected,today);
        var days = new ArrayList<PatientDay>();
        var entries = new ArrayList<DirectoryEntry>();
        var periods = new HashMap<Long, List<Closure>>();
        db.query("""
                select l.doctor_id,l.leave_date,l.starts_at,l.ends_at from doctor_emergency_leave l
                join doctors d on d.id=l.doctor_id where d.hospital_id=? and l.withdrawn_at is null
                and (l.leave_date=? or (l.doctor_id=? and l.leave_date>?))
                """, rs -> {
            periods.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(new Closure(
                    rs.getObject(2,LocalDate.class),rs.getObject(3,LocalTime.class),rs.getObject(4,LocalTime.class)));
        },hospitalId,today,selected,today);
        record Provider(long id, String name, String specialty, boolean accepting, DoctorSchedule schedule) {}
        var providers = db.query("select d.id,d.full_name,d.specialization,d.is_available,p.schedule "
                + DiscoveryService.DOCTORS + " where d.hospital_id=? and " + DiscoveryService.HOSPITAL
                + " order by d.full_name", (rs, i) -> new Provider(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getBoolean(4),
                rs.getString(5) == null ? DoctorSchedule.defaults() : json.readValue(rs.getString(5), DoctorSchedule.class)),
                hospitalId);
        LocalDateTime next = null;
        List<AppointmentType> types = List.of();
        for (var provider : providers) {
            long id = provider.id;
            boolean accepting = provider.accepting;
            var blocked = periods.getOrDefault(id, List.of());
            var schedule = effective(provider.schedule, blocked);
            var booked = visits.getOrDefault(id, Map.of());
            var current = patientDay(accepting, schedule, today, booked.getOrDefault(today, Set.of()), now);
            entries.add(new DirectoryEntry(id, provider.name, provider.specialty, current.status,
                    blocked.stream().anyMatch(c -> c.date.equals(today) && (c.end == null || c.end.isAfter(now.toLocalTime())))));
            if (selected != null && selected == id) {
                types = schedule.revision() == 0 ? List.of(AppointmentType.REGULAR_OPD) : schedule.types();
                if (accepting) next = nextVisit(schedule, booked, now);
                for (int i = 0; i < 7; i++) {
                    var d = first.plusDays(i);
                    days.add(d.equals(today) ? current :
                            patientDay(accepting, schedule, d, booked.getOrDefault(d, Set.of()), now));
                }
            }
        }
        var emergencies = (days.isEmpty() ? List.<Closure>of() : periods.getOrDefault(selected, List.of())).stream()
                .filter(c -> !c.date.isBefore(first) && c.date.isBefore(first.plusDays(7))).toList();
        return new PatientCalendar(entries, days, next, types, emergencies);
    }
}

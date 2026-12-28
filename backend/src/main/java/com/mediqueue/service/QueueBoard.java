package com.mediqueue.service;

import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.entity.Appointment;
import com.mediqueue.exception.InvalidOperationException;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.util.*;
import static com.mediqueue.dto.DoctorSchedule.ZONE;

@Service
@Profile("local & !beta")
public class QueueBoard {
    private final JdbcTemplate db;
    private final DoctorCalendar calendar;
    private final HospitalOperationsService operations;
    private final LiveUpdates live;

    public QueueBoard(JdbcTemplate db, DoctorCalendar calendar, HospitalOperationsService operations, LiveUpdates live) {
        this.db=db;
        this.calendar=calendar;
        this.operations=operations;
        this.live=live;
    }

    record Row(long id,String token,String status,LocalTime slot,boolean arrived,boolean verified,
               boolean skipped,OffsetDateTime started,Integer travel,OffsetDateTime issued) {
        boolean serving() { return status.equals("CALLED") || status.equals("IN_CONSULTATION"); }
        boolean waiting() { return Set.of("BOOKED","CONFIRMED","CHECKED_IN","WAITING").contains(status); }
        boolean active() { return arrived && verified && token!=null && status.equals("WAITING"); }
        String state() {
            if(waiting()) return skipped?"SKIPPED":active()?"WAITING":"VIRTUAL_WAITING";
            return switch(status) {
                case "CONSULTATION_COMPLETED","VISIT_COMPLETED" -> "COMPLETED";
                default -> status;
            };
        }
    }
    public record View(long appointment,String state,String arrival,String serving,Integer ahead,
                       Integer waitMin,Integer waitMax,LocalDateTime estimated,LocalDateTime arriveBy,
                       LocalDateTime leaveBy,Integer travel,boolean eligible,boolean expectedSoon,
                       boolean approaching,boolean delayed,String availability,OffsetDateTime updated,
                       Instant estimateInstant,LocalDateTime reportBy,String guidance,boolean approachAlerts,
                       boolean consultationsStarted) {}
    record Session(List<Row> rows,Map<Long,View> views,QueueSettings policy) {}

    // Call Next and the forecast read this same ordered list under the calendar lock for writes.
    Session session(long doctor,LocalDate day) {
        long hospital=db.queryForObject("select hospital_id from doctors where id=?",Long.class,doctor);
        var rules=operations.getPolicy(hospital);
        var policy=rules.queue();
        var rows=db.query("""
            select id,queue_token,status,slot_time,checked_in_at is not null,
                checked_in_by_user_id is not null,skipped_at is not null,consultation_started_at,
                travel_minutes,token_created_at
            from appointments where doctor_id=? and hospital_id=? and appointment_date=?
            -- A reviewed late arrival goes behind the existing cohort. Later
            -- registrations cannot keep pushing the same patient to the back.
            order by priority_level,
                count(reinsert_after) filter (where status='WAITING') over (order by coalesce(reinsert_after,token_created_at),id
                    rows between unbounded preceding and 1 preceding),
                reinsert_after nulls first,case when ? and booking_source='WALK_IN' then 1 else 0 end,
                slot_time nulls last,created_at,id
            """,(r,i)->new Row(r.getLong(1),r.getString(2),r.getString(3),r.getObject(4,LocalTime.class),
                r.getBoolean(5),r.getBoolean(6),r.getBoolean(7),r.getObject(8,OffsetDateTime.class),
                (Integer)r.getObject(9),r.getObject(10,OffsetDateTime.class)),doctor,hospital,day,
                policy.walkIns()==QueueSettings.WalkIns.ONLINE_FIRST);
        var hours=DoctorCalendar.effective(calendar.read(doctor),calendar.closures(doctor,day)).hours(day);
        boolean active=Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from operational_doctors o join doctors d on d.id=o.id where d.id=? and d.is_available)
            """,Boolean.class,doctor));
        int baseline=hours==null?0:hours.minutes();
        var samples=db.queryForList("""
            select round(extract(epoch from consultation_completed_at-consultation_started_at)/60)::int
            from appointments where doctor_id=? and consultation_completed_at>now()-interval '90 days'
            and consultation_completed_at<=now() and status in ('VISIT_COMPLETED','CONSULTATION_COMPLETED','COMPLETED')
            and consultation_completed_at-consultation_started_at between interval '2 minutes' and interval '3 hours'
            order by consultation_completed_at desc limit 20
            """, Integer.class,doctor);
        return project(rows,policy,day,active?hours:null,calendar.queuePaused(doctor,day),
                duration(baseline,samples),OffsetDateTime.now(ZONE),reportLimit(rules));
    }

    // A later estimate must not send someone past a hard late limit or no-show review.
    static Integer reportLimit(HospitalOperationsService.OperationalPolicyDto rules) {
        Integer late=Boolean.FALSE.equals(rules.allowLateCheckIn())?rules.lateArrivalGraceMins():null;
        Integer review=rules.noShowCutoffMins();
        if(late==null) return review;
        return review==null?late:Math.min(late,review);
    }

    static int duration(int baseline,List<Integer> samples) {
        if(samples.size()<5) return baseline;
        int median=samples.stream().sorted().toList().get(samples.size()/2);
        return (baseline+Math.clamp(median,baseline/2,baseline*2)+1)/2;
    }

    static LocalDateTime fit(LocalDateTime time,LocalDate day,DoctorSchedule.Hours hours,int minutes) {
        if(time==null || hours==null) return null;
        if(time.isBefore(day.atTime(hours.start()))) time=day.atTime(hours.start());
        for(var pause:hours.breaks().stream().sorted(Comparator.comparing(DoctorSchedule.Pause::start)).toList())
            if(time.isBefore(day.atTime(pause.end())) && time.plusMinutes(minutes).isAfter(day.atTime(pause.start())))
                time=day.atTime(pause.end());
        return time.plusMinutes(minutes).isAfter(day.atTime(hours.end()))?null:time;
    }

    static Session project(List<Row> rows,QueueSettings p,LocalDate day,DoctorSchedule.Hours hours,
                           boolean paused,int minutes,OffsetDateTime stamp) {
        return project(rows,p,day,hours,paused,minutes,stamp,null);
    }

    static Session project(List<Row> rows,QueueSettings p,LocalDate day,DoctorSchedule.Hours hours,
                           boolean paused,int minutes,OffsetDateTime stamp,Integer limit) {
        var now=stamp.toLocalDateTime();
        boolean today=now.toLocalDate().equals(day);
        var current=rows.stream().filter(Row::serving).findFirst().orElse(null);
        // A missing serving token can mean a gap between visits. Expose no other visit details.
        boolean consultationsStarted=current!=null || rows.stream().anyMatch(row ->
                row.started()!=null || row.state().equals("COMPLETED"));
        var cursor=paused || hours==null || !today ? null : now;
        String availability=!today?"Scheduled":paused?"Queue paused":hours==null?"Doctor unavailable":
                now.toLocalTime().isBefore(hours.start())?"Before clinic hours":
                !now.toLocalTime().isBefore(hours.end())?"Clinic closed":
                hours.breaks().stream().anyMatch(b->!now.toLocalTime().isBefore(b.start())&&now.toLocalTime().isBefore(b.end()))
                        ?"Doctor on break":"Open";
        if(current!=null && cursor!=null) {
            long elapsed=current.started==null?0:Duration.between(current.started,stamp).toMinutes();
            cursor=cursor.plusMinutes(Math.clamp(minutes-elapsed,1,minutes));
        }
        // Model expected arrivals for remote planning and the actionable line for
        // checked-in patients separately. A virtual booking cannot stall Call Next.
        var readyCursor=cursor;
        int expected=0,ready=0;
        Map<Long,View> result=new LinkedHashMap<>();
        for(var row:rows) {
            boolean waiting=row.waiting() && !row.skipped;
            boolean eligible=waiting && row.active() && availability.equals("Open");
            var due=row.slot==null?null:day.atTime(row.slot);
            boolean overdue=due!=null && now.isAfter(due.plusMinutes(p.checkInGrace()==null?0:p.checkInGrace()));
            boolean counts=waiting && (row.active() || (!row.arrived && !overdue && due!=null));
            Integer ahead=waiting && today ? (row.active() ? ready : expected) : null;
            var scheduled=waiting ? nextStart(cursor,due,day,hours,minutes) : null;
            var estimate=waiting && row.active() ? nextStart(readyCursor,due,day,hours,minutes) : scheduled;
            Integer wait=estimate==null?null:(int)((Duration.between(now,estimate).toSeconds()+59)/60);
            boolean late=estimate!=null && due!=null && p.significantDelay()!=null &&
                    !estimate.isBefore(due.plusMinutes(p.significantDelay()));
            var arrival=estimate==null || row.arrived || p.arrivalBuffer()==null?null:estimate.minusMinutes(p.arrivalBuffer());
            var reportBy=waiting && !row.arrived && due!=null && limit!=null ? due.plusMinutes(limit):null;
            if(arrival!=null && reportBy!=null && arrival.isAfter(reportBy)) arrival=reportBy;
            var depart=arrival==null || row.travel==null?null:arrival.minusMinutes(row.travel);
            boolean near=wait!=null && (QueueSettings.reached(p.minutes(),wait)!=null || QueueSettings.reached(p.ahead(),ahead)!=null);
            var lead=now.plusMinutes(p.reminderLead()==null?0:p.reminderLead());
            boolean soon=arrival!=null && !arrival.isAfter(lead);
            boolean alerts=(p.minutes()!=null && !p.minutes().isEmpty()) || (p.ahead()!=null && !p.ahead().isEmpty());
            String guidance=row.state();
            if(waiting && !row.arrived) {
                if((reportBy!=null && !reportBy.isAfter(now)) || (arrival!=null && !arrival.isAfter(now))
                        || (due!=null && !due.isAfter(now) && arrival==null)) guidance="RECEPTION";
                else if(estimate==null) guidance="UNAVAILABLE";
                else if(soon || (depart!=null && !depart.isAfter(now))) guidance="ARRIVAL";
                else if(near || (depart!=null && !depart.isAfter(lead))) guidance="PREPARE";
            }
            result.put(row.id,new View(row.id,row.state(),row.arrived?"Checked in":"Not checked in",
                    current==null || !today?null:current.token,ahead,wait,wait==null?null:wait+Math.max(1,minutes/2),
                    estimate,arrival,depart,row.travel,eligible,soon,near,late,availability,stamp,
                    estimate==null?null:estimate.atZone(ZONE).toInstant(),reportBy,guidance,alerts,consultationsStarted));
            if(counts) {
                expected++;
                if(row.active()) {
                    ready++;
                    readyCursor=estimate==null?null:estimate.plusMinutes(minutes);
                }
                cursor=scheduled==null?null:scheduled.plusMinutes(minutes);
            }
        }
        return new Session(rows,result,p);
    }

    private static LocalDateTime nextStart(LocalDateTime cursor,LocalDateTime due,LocalDate day,
                                           DoctorSchedule.Hours hours,int minutes) {
        if(cursor==null) return null;
        return fit(due!=null && due.isAfter(cursor)?due:cursor,day,hours,minutes);
    }

    public List<View> personal(List<Appointment> visits,LocalDate day) {
        Map<Long,Session> sessions=new HashMap<>();
        List<View> result=new ArrayList<>();
        for(var a:visits) if(day.equals(a.getAppointmentDate())) {
            var session=sessions.computeIfAbsent(a.getDoctor().getId(),id->session(id,day));
            var view=session.views.get(a.getId());
            if(view!=null) result.add(view);
        }
        return result;
    }

    // A future visit has a token and an optional journey, never a live position.
    // Use the already authorized appointment list, without reading other patients' queues.
    public record Plan(long appointment, Integer travel) {}

    public List<Plan> scheduled(List<Appointment> visits, LocalDate today) {
        var ids=visits.stream()
                .filter(a -> a.getAppointmentDate().isAfter(today) && a.getQueueToken()!=null
                        && a.getCheckedInAt()==null && switch(a.getStatus()) {
                            case CONFIRMED, BOOKED, WAITING -> true;
                            default -> false;
                        })
                .map(Appointment::getId).toList();
        if(ids.isEmpty()) return List.of();
        return new org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate(db).query(
                "select id,travel_minutes from appointments where id in (:ids) order by appointment_date,slot_time,id",
                Map.of("ids",ids),(r,i)->new Plan(r.getLong(1),(Integer)r.getObject(2)));
    }

    @Transactional
    public void travel(String email,long id,Integer minutes) {
        calendar.lockVisit(id);
        var visits=db.queryForList("""
            update appointments a set travel_minutes=? from patients p,users u
            where a.id=? and p.id=a.patient_id and u.id in (p.user_id,a.booked_by_user_id)
            and u.is_active and lower(u.email)=lower(?) and u.role='PATIENT'
            and a.checked_in_at is null and a.status in ('CONFIRMED','BOOKED','WAITING')
            and a.appointment_date>=? returning a.doctor_id,a.appointment_date
            """,minutes,id,email,LocalDate.now(ZONE));
        if(visits.isEmpty()) throw new InvalidOperationException("Travel planning unavailable for this visit.");
        var a=visits.getFirst();
        live.doctor((Long)a.get("doctor_id"),((java.sql.Date)a.get("appointment_date")).toLocalDate(),false);
    }
}

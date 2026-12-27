package com.mediqueue.service;

import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.*;
import jakarta.persistence.EntityManager;
import java.time.*;
import java.util.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.*;
import static com.mediqueue.dto.DoctorSchedule.ZONE;

@Service
@Profile("local & !beta")
public class QueueAlerts {
    private final JdbcTemplate db;
    private final EntityManager em;
    private final QueueBoard queues;
    private final NotificationService notices;
    private final ApplicationEventPublisher events;
    private final LiveUpdates live;

    public QueueAlerts(JdbcTemplate db,EntityManager em,QueueBoard queues,NotificationService notices,
                       ApplicationEventPublisher events,LiveUpdates live) {
        this.db=db;
        this.em=em;
        this.queues=queues;
        this.notices=notices;
        this.events=events;
        this.live=live;
    }

    // A clock tick also advances estimates and break transitions when no one touches the desk.
    @Scheduled(fixedDelay=60000,initialDelay=30000)
    @Transactional
    public void tick() {
        var today=LocalDate.now(ZONE);
        for(long doctor:db.queryForList("""
            select d.id from doctors d where exists (
                select 1 from appointments where doctor_id=d.id and appointment_date=?
                and status in ('CONFIRMED','BOOKED','WAITING','CHECKED_IN','CALLED','IN_CONSULTATION'))
            order by d.id for update of d skip locked
            """,Long.class,today)) live.doctor(doctor,today,false);
    }

    @TransactionalEventListener(phase=TransactionPhase.BEFORE_COMMIT)
    public void update(LiveUpdates.Change event) {
        em.flush();
        var today=LocalDate.now(ZONE);
        var day=event.day()==null?today:event.day();
        evaluate(queues.session(event.doctor(),day),event,day.equals(today));
        if(today.equals(event.previous()) && !day.equals(today))
            evaluate(queues.session(event.doctor(),today),event,true);
    }

    private boolean claim(QueueBoard.Row row,String key) {
        return db.update("""
                insert into queue_alerts(appointment_id,issued_at,event_key) values(?,?,?)
                on conflict do nothing
                """,row.id(),row.issued(),key)==1;
    }

    private void evaluate(QueueBoard.Session session,LiveUpdates.Change event,boolean today) {
        var p=session.policy();
        for(var r:session.rows()) {
            if(r.issued()==null) continue;
            var v=session.views().get(r.id());
            var messages=new ArrayList<String>();
            String type="QUEUE_UPDATE";
            if(Objects.equals(event.appointment(),r.id())) {
                if(r.status().equals("CONFIRMED") && event.availability() && claim(r,"confirmed")) {
                    type=event.previous()==null?"QUEUE_CONFIRMED":"QUEUE_MOVED";
                    messages.add((event.previous()==null?"Confirmed":"Rescheduled")+" · Virtual token "+r.token()+".");
                }
                if(r.active() && claim(r,"checked-in")) {
                    type="QUEUE_CHECKED_IN";
                    messages.add("Reception verified your check-in. Token "+r.token()+" is active.");
                }
                if(r.status().equals("CALLED") && claim(r,"called")) {
                    type="QUEUE_CALLED";
                    messages.add("Your turn has arrived. Please proceed to the consultation room.");
                }
                if(r.status().equals("CANCELLED") && claim(r,"cancel")) {
                    type="QUEUE_CANCELLED";
                    messages.add("Appointment cancelled.");
                }
                if(r.status().equals("NO_SHOW") && claim(r,"absent")) {
                    type="QUEUE_NO_SHOW";
                    messages.add("Reception recorded a no-show.");
                }
                if(r.skipped() && claim(r,"skip:"+db.queryForObject(
                        "select skipped_at::text from appointments where id=?",String.class,r.id()))) {
                    type="QUEUE_SKIPPED";
                    messages.add("Temporarily skipped. Visit reception for arrival review.");
                }
            }
            if(today && r.waiting() && !r.skipped()) {
                var reminders=new ArrayList<String>();
                boolean changed=observe(r,v,p,reminders);
                String reminderType=changed?"QUEUE_DELAY":"QUEUE_UPDATE";
                if(v.waitMin()!=null) {
                    var ahead=QueueSettings.reached(p.ahead(),v.ahead());
                    var mins=QueueSettings.reached(p.minutes(),v.waitMin());
                    if(ahead!=null && claim(r,"ahead:"+ahead))
                        reminders.add("Turn approaching · "+v.ahead()+" estimated ahead.");
                    if(mins!=null && claim(r,"minutes:"+mins))
                        reminders.add("Estimated consultation in "+v.waitMin()+"–"+v.waitMax()+" min.");
                    if(!changed && !reminders.isEmpty() && v.approaching()) reminderType="QUEUE_APPROACHING";
                    if(v.delayed() && claim(r,"delay")) {
                        reminderType="QUEUE_DELAY";
                        reminders.add("Doctor running late.");
                    }
                    var lead=v.updated().toLocalDateTime().plusMinutes(p.reminderLead()==null?0:p.reminderLead());
                    if(v.leaveBy()!=null && !v.leaveBy().isAfter(lead) && claim(r,"leave")) {
                        reminderType="QUEUE_ARRIVAL";
                        reminders.add("Recommended departure "+v.leaveBy().toLocalTime().withSecond(0).withNano(0)+" IST. Check your travel plan.");
                    }
                    if(v.expectedSoon() && claim(r,"arrival")) {
                        reminderType="QUEUE_ARRIVAL";
                        reminders.add("Recommended hospital arrival "+v.arriveBy().toLocalTime().withSecond(0).withNano(0)+" IST.");
                    }
                    if(!r.arrived() && (v.expectedSoon() || v.approaching()) && claim(r,"check-in"))
                        reminders.add("Please check in at reception on arrival.");
                }
                if(!reminders.isEmpty()) deliver(r.id(),reminderType,String.join(" ",reminders),
                        messages.isEmpty() && Boolean.TRUE.equals(p.email()));
            }
            if(!messages.isEmpty()) deliver(r.id(),type,String.join(" ",messages),Boolean.TRUE.equals(p.email()));
        }
    }

    private boolean observe(QueueBoard.Row row,QueueBoard.View v,QueueSettings p,List<String> messages) {
        var prior=db.queryForList("""
            select availability,estimate from queue_observations where appointment_id=? and issued_at=? for update
            """,row.id(),row.issued());
        String old=prior.isEmpty()?null:(String)prior.getFirst().get("availability");
        LocalDateTime baseline=prior.isEmpty() || prior.getFirst().get("estimate")==null ? null :
                ((java.sql.Timestamp)prior.getFirst().get("estimate")).toLocalDateTime();
        if(!v.availability().equals(old)) {
            if(Set.of("Queue paused","Doctor on break","Doctor unavailable").contains(v.availability()))
                messages.add(v.availability()+". Check your queue before travelling.");
            else if("Queue paused".equals(old) || "Doctor on break".equals(old) || "Doctor unavailable".equals(old))
                messages.add("Queue resumed. Check your latest estimate.");
        }
        boolean changed=false;
        if(v.estimated()!=null && baseline!=null && p.significantDelay()!=null &&
                Math.abs(Duration.between(baseline,v.estimated()).toMinutes())>=p.significantDelay()) {
            changed=claim(row,"change:"+(v.updated().toEpochSecond()/900));
            if(changed)
                messages.add("Your estimated consultation time changed significantly.");
            baseline=v.estimated();
        }
        if(baseline==null) baseline=v.estimated();
        db.update("""
            insert into queue_observations(appointment_id,issued_at,availability,estimate) values(?,?,?,?)
            on conflict(appointment_id) do update set issued_at=excluded.issued_at,
            availability=excluded.availability,estimate=excluded.estimate
            """,row.id(),row.issued(),v.availability(),baseline);
        return changed;
    }

    List<Long> recipients(long appointment) {
        return db.queryForList("""
            select u.id from appointments a join patients p on p.id=a.patient_id
            join users u on u.id in (p.user_id,a.booked_by_user_id)
            where a.id=? and u.is_active and u.role='PATIENT'
            """,Long.class,appointment);
    }

    void requestMail(long uid) {
        events.publishEvent(new LabAlerts.Delivery(uid,"PATIENT","Appointment update",
                "Your queue has changed. Sign in to review your appointment."));
    }

    private void deliver(long appointment,String type,String message,boolean email) {
        for(long uid:recipients(appointment)) {
            Notification n=new Notification();
            n.setChannel(NotificationChannel.IN_APP);
            n.setStatus(NotificationStatus.DELIVERED);
            n.setRecipientAddress("user:"+uid);
            n.setNotificationType(type);
            n.setSubject("Appointment #"+appointment+" · Queue update");
            n.setMessageBody(message);
            notices.createNotification(n,uid,appointment);
            if(email) requestMail(uid);
        }
    }
}

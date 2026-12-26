package com.mediqueue.service;

import com.mediqueue.email.EmailService;
import com.mediqueue.email.EmailTemplates;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;

@Service
@Profile("local & !beta")
public class LabAlerts {
    private final JdbcTemplate db;
    private final NotificationService notices;
    private final LiveUpdates live;
    private final ApplicationEventPublisher events;
    private final SimpMessagingTemplate broker;
    private final EmailService mail;
    @Value("${app.base-url:http://localhost:5173}") private String base;

    public LabAlerts(JdbcTemplate db,NotificationService notices,LiveUpdates live,ApplicationEventPublisher events,
                     SimpMessagingTemplate broker,EmailService mail) {
        this.db=db;
        this.notices=notices;
        this.live=live;
        this.events=events;
        this.broker=broker;
        this.mail=mail;
    }

    record Refresh(long hospital) {}
    record Delivery(long user,String role,String subject,String message) {}

    void refresh(long hospital) { events.publishEvent(new Refresh(hospital)); }

    @TransactionalEventListener
    public void sync(Refresh refresh) {
        for (String recipient:db.queryForList("""
                select 'LAB_TECHNICIAN-'||s.user_id from lab_staff s join users u on u.id=s.user_id
                where s.hospital_id=? and u.is_active
                union select 'RECEPTIONIST-'||user_id from hospital_receptionists where hospital_id=?
                union select 'HOSPITAL_ADMIN-'||admin_user_id from hospitals where id=?
                """,String.class,refresh.hospital,refresh.hospital,refresh.hospital))
            broker.convertAndSendToUser(recipient,"/queue/dashboard","sync");
    }

    void patient(long appointment,String type,String subject) {
        for (long uid:db.queryForList("""
            select u.id from appointments a join patients p on p.id=a.patient_id join users u on u.id=p.user_id
            where a.id=? and u.is_active
            union select fm.owner_user_id from appointments a join patients p on p.id=a.patient_id
            join family_members fm on fm.patient_id=p.id join users u on u.id=fm.owner_user_id
            where a.id=? and u.is_active and fm.consent_status='GRANTED'
            and (fm.share_medical_history or (fm.is_guardian and p.user_id is null and not p.has_account
            and p.identity_verified and p.date_of_birth>(now() at time zone 'Asia/Kolkata')::date-interval '18 years'))
            """,Long.class,appointment,appointment)) {
            deliver(uid,appointment,type,subject,"PATIENT","Open My Health Records for details.");
            live.notifyPatientUser(uid);
        }
    }

    void doctor(long appointment,String type,String subject) {
        for (long uid:db.queryForList("""
            select d.user_id from appointments a join operational_doctors d on d.id=a.doctor_id
            and d.hospital_id=a.hospital_id where a.id=?
            """,Long.class,appointment))
            deliver(uid,appointment,type,subject,"DOCTOR","Review the laboratory worklist in your dashboard.");
    }

    private void deliver(long uid,long appointment,String type,String subject,String role,String message) {
        Notification n=new Notification();
        n.setChannel(NotificationChannel.IN_APP);
        n.setStatus(NotificationStatus.DELIVERED);
        n.setRecipientAddress("user:"+uid);
        n.setNotificationType(type);
        n.setSubject(subject);
        n.setMessageBody(message);
        notices.createNotification(n,uid,appointment);
        events.publishEvent(new Delivery(uid,role,subject,message));
    }

    @TransactionalEventListener
    public void optionalMail(Delivery delivery) {
        if (delivery.role.equals("DOCTOR"))
            broker.convertAndSendToUser("DOCTOR-"+delivery.user,"/queue/dashboard","sync");
        try {
            for (String email:db.queryForList("""
                    select email from users where id=? and is_active and email_verified_at is not null
                    """,String.class,delivery.user))
                if (!email.endsWith(".test"))
                    mail.send(EmailTemplates.notice(email,delivery.subject,delivery.message,"Open MADEASI",base+"/dashboard"));
        } catch (RuntimeException ignored) {
            // Optional transport runs after the clinical transaction commits.
        }
    }
}

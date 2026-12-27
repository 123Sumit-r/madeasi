package com.mediqueue.service;

import com.mediqueue.entity.Appointment;
import java.time.LocalDate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;

@Service
@Profile("local & !beta")
public class LiveUpdates {
    private final ApplicationEventPublisher events;
    private final JdbcTemplate db;
    private final SimpMessagingTemplate broker;

    public LiveUpdates(ApplicationEventPublisher events, JdbcTemplate db, SimpMessagingTemplate broker) {
        this.events = events;
        this.db = db;
        this.broker = broker;
    }

    record Change(long doctor, LocalDate day, LocalDate previous, Long appointment, boolean availability) {}

    record HospitalChange(long hospital,long owner,boolean directory) {}

    @TransactionalEventListener
    public void hospitalChanged(HospitalChange change) {
        broker.convertAndSendToUser("HOSPITAL_ADMIN-"+change.owner,"/queue/dashboard","sync");
        if (change.directory) {
            broker.convertAndSend("/topic/calendar/"+change.hospital,"sync");
            broker.convertAndSend("/topic/directory","sync");
        }
    }

    public void appointment(Appointment visit, LocalDate previous, boolean availability) {
        events.publishEvent(new Change(visit.getDoctor().getId(), visit.getAppointmentDate(), previous,
                visit.getId(), availability));
    }

    public void doctor(long doctorId, LocalDate day, boolean availability) {
        events.publishEvent(new Change(doctorId, day, null, null, availability));
    }

    public void notifyPatientUser(long userId) {
        events.publishEvent(new PatientSync(userId));
    }

    record PatientSync(long userId) {}

    @TransactionalEventListener
    public void patientSynced(PatientSync sync) {
        broker.convertAndSendToUser("PATIENT-" + sync.userId, "/queue/dashboard", "sync");
    }

    // One lookup for the doctor, hospital owner and patients whose queue could change.
    // The old queue also needs a refresh when an appointment moves to another day.
    @TransactionalEventListener
    public void committed(Change change) {
        var recipients = db.queryForList("""
                select 'DOCTOR-' || d.user_id from doctors d where d.id=?
                union select 'HOSPITAL_ADMIN-' || h.admin_user_id from hospitals h
                    join doctors d on d.hospital_id=h.id where d.id=? and h.admin_user_id is not null
                union select 'RECEPTIONIST-' || r.user_id from hospital_receptionists r
                    join doctors d on d.hospital_id=r.hospital_id
                    join users u on u.id=r.user_id
                    where d.id=? and u.is_active
                union select 'PATIENT-' || p.user_id from appointments a join patients p on p.id=a.patient_id
                    where a.doctor_id=? and (cast(? as date) is null or a.appointment_date in (?,?)) and p.user_id is not null
                    and (a.id=? or a.status in ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED','EMERGENCY_LEAVE'))
                union select 'PATIENT-' || a.booked_by_user_id from appointments a
                    where a.doctor_id=? and (cast(? as date) is null or a.appointment_date in (?,?)) and a.booked_by_user_id is not null
                    and (a.id=? or a.status in ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED','EMERGENCY_LEAVE'))
                """, String.class, change.doctor, change.doctor, change.doctor, change.doctor, change.day, change.day,
                change.previous, change.appointment, change.doctor, change.day, change.day, change.previous, change.appointment);
        for (String user : recipients) broker.convertAndSendToUser(user, "/queue/dashboard", "sync");
        if (change.availability) {
            Long hospital = db.queryForObject("select hospital_id from doctors where id=?", Long.class, change.doctor);
            broker.convertAndSend("/topic/calendar/" + hospital, "sync");
            broker.convertAndSend("/topic/directory", "sync");
        }
    }
}

package com.mediqueue.service;

import com.mediqueue.dto.ClinicalNote;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.enums.*;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.security.DoctorScope;
import java.time.LocalDate;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

@Service
@Profile("local & accounts & !beta")
@Transactional
public class Consultations {
    private final JdbcTemplate db;
    private final DoctorScope scope;
    private final DoctorCalendar calendar;
    private final AppointmentService appointments;
    private final HealthRecordService records;
    private final NotificationService notifications;
    private final Prescriptions prescriptions;
    private final LiveUpdates live;
    private final JsonMapper json;
    private final TransactionTemplate independent;

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private FollowUpService followUps;

    @org.springframework.beans.factory.annotation.Autowired
    private Laboratory labs;

    public Consultations(JdbcTemplate db,DoctorScope scope,DoctorCalendar calendar,AppointmentService appointments,
                         HealthRecordService records,NotificationService notifications,LiveUpdates live,
                         JsonMapper json,PlatformTransactionManager manager,Prescriptions prescriptions) {
        this.prescriptions=prescriptions;
        this.db=db;
        this.scope=scope;
        this.calendar=calendar;
        this.appointments=appointments;
        this.records=records;
        this.notifications=notifications;
        this.live=live;
        this.json=json;
        independent=new TransactionTemplate(manager);
        independent.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
    }

    private record Visit(long id,long patient,long patientUser,long doctor,long doctorUser,long hospital,
                         String status,LocalDate day,String author) {}
    private static LocalDate today() { return LocalDate.now(DoctorSchedule.ZONE); }
    private static InvalidOperationException invalid(String message) { return new InvalidOperationException(message); }

    private long user(String email,String role) {
        return db.queryForList("""
            select id from users where lower(email)=lower(?) and role=? and is_active and email_verified_at is not null
            """,Long.class,email,role).stream().findFirst().orElseThrow(()->new AccessDeniedException("Inactive account"));
    }

    private void audit(long actor,Long patient,long id,String action,String event) {
        db.update("""
            insert into audit_logs(actor_user_id,patient_id,target_table,target_record_id,action,details_json)
            values (?,?,'consultation_sessions',?,?,jsonb_build_object('event',cast(? as text)))
            """,actor,patient,id,action,event);
    }

    private AccessDeniedException denied(long actor,long id) {
        independent.executeWithoutResult(tx->audit(actor,null,id,"ACCESS_DENIED","Access refused"));
        return new AccessDeniedException("Access refused");
    }

    // Lock the same listing(s) and visit as booking/cancellation, then check current eligibility.
    private Visit visit(long id,long actor,boolean doctor) {
        Long listing=doctor?scope.selected(actor).orElseThrow(()->denied(actor,id)).getId():null;
        calendar.lockVisit(id);
        var visits=db.query("""
            select a.id,p.id,p.user_id,d.id,d.user_id,h.id,a.status,a.appointment_date,d.full_name
            from appointments a join patients p on p.id=a.patient_id
            join doctors d on d.id=a.doctor_id and d.hospital_id=a.hospital_id
            join hospitals h on h.id=a.hospital_id
            where a.id=? and (case when ? then d.user_id=? and d.id=? and exists(
                select from operational_doctors o join doctor_applications da on da.user_id=o.user_id
                where o.id=d.id and da.status='APPROVED')
                else p.user_id=? end) for share of h
            """,(r,n)->new Visit(r.getLong(1),r.getLong(2),r.getLong(3),r.getLong(4),r.getLong(5),
                    r.getLong(6),r.getString(7),r.getObject(8,LocalDate.class),r.getString(9)),
                id,doctor,actor,listing,actor);
        return visits.stream().findFirst().orElseThrow(()->denied(actor,id));
    }

    private Visit active(String email,long id) {
        long actor=user(email,"DOCTOR");
        var v=visit(id,actor,true);
        if (!v.status.equals("IN_CONSULTATION")) throw invalid("Open a current consultation first.");
        return v;
    }

    private void notice(long recipient,long id,String event,String text) {
        if(recipient==0) return; // No account for a walk-in or dependent
        var n=new Notification();
        n.setChannel(NotificationChannel.IN_APP);
        n.setStatus(NotificationStatus.DELIVERED);
        n.setRecipientAddress("user:"+recipient);
        n.setNotificationType(event);
        n.setSubject("MADEASI update");
        n.setMessageBody(text);
        notifications.createNotification(n,recipient,id);
    }

    public Map<String,Object> current(String email) {
        long actor=user(email,"DOCTOR");
        var listing=scope.selected(actor);
        if (listing.isEmpty()) return Map.of("active",false);
        var rows=db.queryForList("""
            select a.id,a.status from appointments a
            where a.doctor_id=? and (a.status='IN_CONSULTATION' or (a.status='CALLED' and a.appointment_date=?))
            order by case when a.status='IN_CONSULTATION' then 0 else 1 end, a.called_at desc nulls last, a.id desc
            limit 1
            """,listing.get().getId(),today());
        if (rows.isEmpty()) return Map.of("active",false);
        var row=rows.getFirst();
        return Map.of("active",true,"appointmentId",row.get("id"),"status",row.get("status"));
    }

    public void start(String email,long id) {
        long actor=user(email,"DOCTOR");
        var v=visit(id,actor,true);
        if (!v.status.equals("IN_CONSULTATION")) {
            if (!v.day.equals(today()) || !v.status.equals("CALLED"))
                throw invalid("Reception must call this patient first.");
            if (!db.queryForList("""
                select a.id from appointments a join doctors d on a.doctor_id=d.id
                where d.user_id=? and a.status='IN_CONSULTATION'
                """,Long.class,actor).isEmpty()) throw invalid("Finish your current consultation first.");
            appointments.updateAppointmentStatus(id,AppointmentStatus.IN_CONSULTATION);
        }
        int created=db.update("insert into consultation_sessions(appointment_id) values (?) on conflict do nothing",id);
        if (created==1) audit(actor,v.patient,id,"CREATE","Consultation started");
    }

    private static final String GRANTED="s.revoked_at is null and s.expires_at>clock_timestamp()";
    private static final String ACCESS="""
        case when s.revoked_at is not null then 'REVOKED'
             when s.expires_at>clock_timestamp() then 'GRANTED'
             when s.expires_at is not null then 'EXPIRED'
             when s.requested_at is not null then 'REQUESTED' else 'NOT_REQUESTED' end as access
        """;

    public Map<String,Object> chart(String email,long id) {
        var v=active(email,id);
        var result=db.queryForMap("""
            select p.full_name,p.madeasi_health_id,p.hospital_patient_id,p.gender,
                   extract(year from age(?,p.date_of_birth))::int as age,
                   p.blood_group,p.allergies_summary,p.chronic_conditions,x.current_medications,
                   x.previous_surgeries,x.family_history,a.chief_complaint,a.appointment_date,a.slot_time,
                   a.appointment_type,a.booking_source,a.visit_type,a.follow_up_id,a.token_number,a.queue_token,
                   h.name as hospital,s.revision,s.draft::text as content,
                   s.expires_at,s.updated_at,
            """+ACCESS+"""
            from consultation_sessions s join appointments a on a.id=s.appointment_id
            join hospitals h on a.hospital_id=h.id join patients p on a.patient_id=p.id
            left join patient_profile_details x on x.patient_id=p.id where a.id=?
            """,today(),id);
        var content=(String)result.remove("content");
        if (content!=null) result.put("draft",json.readValue(content,ClinicalNote.class));
        result.put("accountless",v.patientUser==0);
        result.put("catalog",labs.catalog(v.hospital));
        result.put("prescriber",prescriptions.context(id));
        if (followUps != null) {
            var fuContext = followUps.followUpContextForConsultation(id);
            if (fuContext != null) result.put("follow_up_context", fuContext);
        }
        audit(v.doctorUser,v.patient,id,"VIEW","Consultation and self-reported profile");
        return result;
    }

    public long save(String email,long id,long revision,ClinicalNote note) {
        var v=active(email,id);
        note.validate(false,today());
        int rows=db.update("""
            update consultation_sessions set draft=cast(? as jsonb),revision=revision+1,updated_at=now()
            where appointment_id=? and revision=? and record_id is null
            """,json.writeValueAsString(note),id,revision);
        if (rows!=1) throw invalid("Draft has changed. Reopen the consultation.");
        audit(v.doctorUser,v.patient,id,"UPDATE","Draft saved");
        return revision+1;
    }

    public void request(String email,long id) {
        var v=active(email,id);
        if(v.patientUser==0) throw invalid("No linked patient account is available for consent.");
        if (db.update("""
            update consultation_sessions set requested_at=now() where appointment_id=?
            and requested_at is null and granted_at is null and revoked_at is null
            """,id)!=1) throw invalid("A request or decision already exists for this visit.");
        audit(v.doctorUser,v.patient,id,"UPDATE","History requested");
        notice(v.patientUser,id,"HISTORY_REQUEST","Review a sharing request in Medical History.");
        live.appointment(appointments.getAppointmentById(id),null,false);
    }

    public void consent(String email,long id,boolean grant) {
        long actor=user(email,"PATIENT");
        var v=visit(id,actor,false);
        if (!v.status.equals("IN_CONSULTATION")) throw invalid("This visit is not in progress.");
        int rows=grant ? db.update("""
            update consultation_sessions set granted_at=now(),expires_at=now()+interval '1 hour',revoked_at=null
            where appointment_id=? and record_id is null and exists(select from operational_doctors where id=?)
            and (expires_at is null or expires_at<=now() or revoked_at is not null)
            """,id,v.doctor) : db.update("""
            update consultation_sessions set revoked_at=now() where appointment_id=? and record_id is null
            and revoked_at is null and (granted_at is not null or requested_at is not null)
            """,id);
        if (rows!=1) throw invalid("Access changed. Refresh the visit.");
        audit(actor,v.patient,id,grant?"CONSENT_GRANTED":"CONSENT_REVOKED","Visit history access");
        notice(v.doctorUser,id,grant?"HISTORY_GRANTED":"HISTORY_REVOKED",
                grant?"History access granted for a current visit.":"History access withdrawn for a visit.");
        live.appointment(appointments.getAppointmentById(id),null,false);
    }
    public Map<String,Object> mine(String email) {
        long actor=user(email,"PATIENT");
        long patient=db.queryForObject("select id from patients where user_id=?",Long.class,actor);
        var access=db.queryForList("""
            select a.id,d.full_name as doctor,h.name as hospital,a.appointment_date,s.expires_at,
            """+ACCESS+"""
            from consultation_sessions s join appointments a on a.id=s.appointment_id
            join doctors d on d.id=a.doctor_id join hospitals h on h.id=a.hospital_id
            where a.patient_id=? and a.status='IN_CONSULTATION' order by a.id desc
            """,patient);
        var profile=db.queryForMap("""
            select p.id as patient_id,p.full_name,p.madeasi_health_id,p.gender,
                   to_char(p.date_of_birth,'YYYY-MM-DD') as date_of_birth,
                   case when p.date_of_birth is null or p.date_of_birth>? or p.date_of_birth<date '1900-01-01' then null
                        else extract(year from age(?,p.date_of_birth))::int end as age,
                   p.blood_group,p.allergies_summary,p.chronic_conditions,
                   x.previous_surgeries,x.family_history,x.current_medications
            from patients p left join patient_profile_details x on x.patient_id=p.id where p.id=?
            """,today(),today(),patient);
        List<Map<String,Object>> patientFollowUps = followUps != null ? followUps.listForPatient(patient) : List.of();
        return Map.of("access",access,"profile",profile,"records",timeline(actor,patient,null,null),"followUps",patientFollowUps);
    }

    // A queue event can arrive while a completed chart is being unmounted.
    // Refresh permission only, without reloading the draft or patient profile.
    public Map<String,Object> access(String email,long id) {
        var v=visit(id,user(email,"DOCTOR"),true);
        if (!v.status.equals("IN_CONSULTATION")) return Map.of("access","CLOSED");
        return db.queryForMap("select s.expires_at,"+ACCESS+
                " from consultation_sessions s where s.appointment_id=?",id);
    }

    record LabAccess(long patient,Long hospital) {}
    LabAccess authorizedLabPatient(String email,long id) {
        var v=active(email,id);
        if (db.queryForList("select appointment_id from consultation_sessions s where appointment_id=? and "+GRANTED,
                Long.class,id).isEmpty()) throw denied(v.doctorUser,id);
        return new LabAccess(v.patient,v.patientUser==0?v.hospital:null);
    }

    public List<Map<String,Object>> history(String email,long id) {
        var v=active(email,id);
        if (db.queryForList("select appointment_id from consultation_sessions s where appointment_id=? and "+GRANTED,
                Long.class,id).isEmpty()) throw denied(v.doctorUser,id);
        return timeline(v.doctorUser,v.patient,id,v.patientUser==0 ? v.hospital : null);
    }

    // Explicit patient-facing projection for both readers. Private clinical_notes,
    // unfinished drafts, legacy confidential records and unrelated reports stay out.
    List<Map<String,Object>> timeline(long actor,long patient,Long visit,Long hospital) {
        var rows=db.queryForList("""
            select r.id,r.appointment_id,r.visit_date,(r.visit_date at time zone 'Asia/Kolkata')::date as day,
                coalesce(s.summary->>'hospital',h.name) as hospital,
                coalesce(s.summary->>'doctor',d.full_name) as doctor,
                coalesce(s.summary->>'specialization',d.specialization) as specialization,
                r.diagnosis,r.symptoms_summary as symptoms,r.follow_up_date as "followUpDate",
                s.summary::text as details,case when s.record_id is not null then r.vitals_json::text end as measurements,
                (select jsonb_agg(jsonb_build_object('reason',m.reason,'correction',m.correction,
                 'author',m.author_name,'created',m.created_at) order by m.id desc)::text
                 from record_amendments m where m.record_id=r.id) as amendments
            from health_records r join doctors d on d.id=r.doctor_id join hospitals h on h.id=r.hospital_id
            left join consultation_sessions s on s.record_id=r.id and s.appointment_id=r.appointment_id
            left join appointments a on a.id=r.appointment_id
            where r.patient_id=? and (?::bigint is null or r.hospital_id=?) and r.is_confidential=false and (r.appointment_id is null or
             (a.status in ('COMPLETED','CONSULTATION_COMPLETED','VISIT_COMPLETED') and a.patient_id=r.patient_id and a.hospital_id=r.hospital_id and a.doctor_id=r.doctor_id))
            order by r.visit_date desc,r.id desc
            """,patient,hospital,hospital);
        for (var row:rows) {
            for (String field:List.of("details","measurements","amendments")) {
                String value=(String)row.get(field);
                if (value!=null) row.put(field,json.readTree(value));
            }
        }
        prescriptions.attach(rows);
        audit(actor,patient,visit==null?patient:visit,"VIEW",visit==null?"Own history, profile and prescriptions":"Shared summaries and prescriptions");
        return rows;
    }

    public void complete(String email,long id,long revision) {
        var v=active(email,id);
        var draft=db.queryForList("""
            select draft::text from consultation_sessions where appointment_id=? and revision=?
            and draft is not null and record_id is null
            """,String.class,id,revision).stream().findFirst()
                .orElseThrow(()->invalid("Save and review the latest draft first."));
        var note=json.readValue(draft,ClinicalNote.class);
        note.validate(true,today());
        var record=new HealthRecord();
        record.setRecordCode("VIS-"+id);
        record.setDiagnosis(note.diagnosis());
        record.setSymptomsSummary(note.symptoms());
        record.setClinicalNotes(note.privateNotes());
        record.setVitalsJson(note.vitals());
        var resolvedFollowUpDate = note.resolveFollowUpDate(today());
        var resolvedFollowUpReason = note.resolveFollowUpReason();
        record.setFollowUpDate(resolvedFollowUpDate);
        if (note.prescription()!=null) record.setPrescriptionJson(Map.of("reference","RX-"+id,"version",1));
        var saved=records.createHealthRecord(record,v.patient,v.doctor,v.hospital,id);
        var summary=note.summary();
        if ((summary.get("followUp")==null || summary.get("followUp").isBlank()) && resolvedFollowUpReason!=null) {
            summary.put("followUp",resolvedFollowUpReason);
        }
        summary.put("doctor",v.author);
        summary.put("specialization",db.queryForObject("select specialization from doctors where id=?",String.class,v.doctor));
        summary.put("hospital",db.queryForObject("select name from hospitals where id=?",String.class,v.hospital));
        if (db.update("""
            update consultation_sessions set draft=null,summary=cast(? as jsonb),record_id=?,updated_at=now(),
                revision=revision+1 where appointment_id=? and revision=? and record_id is null
            """,json.writeValueAsString(summary),saved.getId(),id,revision)!=1)
            throw invalid("This visit has changed.");
        if (note.prescription()!=null) {
            prescriptions.issue(v.doctorUser,id,note);
            audit(v.doctorUser,v.patient,id,"CREATE","Prescription issued");
            notice(v.patientUser,id,"RX_ISSUED","A new prescription is available in My Health Records.");
        }
        appointments.updateAppointmentStatus(id,AppointmentStatus.CONSULTATION_COMPLETED);
        if (followUps != null) {
            followUps.markCompletedForAppointment(id);
            Long followUpId=followUps.recordFromConsultation(id, v.patient, saved.getId(), v.doctor, v.hospital, note);
            if (note.diagnostics()!=null) labs.order(id,saved.getId(),v.doctorUser,note.diagnostics(),followUpId);
        }
        for(long staff:db.queryForList("""
            select r.user_id from hospital_receptionists r join users u on u.id=r.user_id
            where r.hospital_id=? and u.is_active and u.role='RECEPTIONIST'
            """,Long.class,v.hospital))
            notice(staff,id,"CONSULTATION_COMPLETED","Consultation #"+id+" finished. Confirm departure at reception.");
        audit(v.doctorUser,v.patient,id,"CREATE","Consultation finalized");
        notice(v.patientUser,id,"VISIT_COMPLETED","Consultation completed. Your summary is available in My Health Records.");
        for(long booker:db.queryForList("""
                select u.id from appointments a join users u on u.id=a.booked_by_user_id
                where a.id=? and u.id<>? and u.is_active and u.role='PATIENT'
                """,Long.class,id,v.patientUser))
            notice(booker,id,"VISIT_COMPLETED","Consultation completed for appointment #"+id+".");
        if (resolvedFollowUpDate!=null || resolvedFollowUpReason!=null)
            notice(v.patientUser,id,"VISIT_FOLLOW_UP","Review the follow-up recommendation in My Health Records.");
    }

    public Map<String,Object> prescriptionStatus(String email,long id) {
        long actor=user(email,"DOCTOR");
        var v=visit(id,actor,true);
        if (!Set.of("COMPLETED","CONSULTATION_COMPLETED","VISIT_COMPLETED").contains(v.status)) throw invalid("This consultation is not finalized.");
        return prescriptions.status(actor,id);
    }

    public void retire(String email,long id,int version,String reason,com.mediqueue.dto.PrescriptionPlan replacement) {
        long actor=user(email,"DOCTOR");
        var v=visit(id,actor,true);
        if (!Set.of("COMPLETED","CONSULTATION_COMPLETED","VISIT_COMPLETED").contains(v.status)) throw invalid("This consultation is not finalized.");
        prescriptions.retire(actor,id,version,reason,replacement);
        audit(actor,v.patient,id,"UPDATE",(replacement==null?"Cancelled":"Superseded")+" prescription version "+version);
        notice(v.patientUser,id,replacement==null?"RX_CANCELLED":"RX_REVISED",
                replacement==null?"A prescription was cancelled. Check My Prescriptions.":"A revised prescription is available in My Prescriptions.");
        live.appointment(appointments.getAppointmentById(id),null,false);
    }

    public byte[] prescriptionPdf(String email,long key) {
        long actor=user(email,"PATIENT");
        var version=prescriptions.own(actor,key);
        long id=version.document().visit().appointment();
        var patient=db.queryForObject("select patient_id from appointments where id=?",Long.class,id);
        byte[] pdf=PrescriptionPdf.render(version);
        audit(actor,patient,id,"EXPORT","Prescription PDF version "+version.version());
        return pdf;
    }

    public void amend(String email,long id,String reason,String correction) {
        long actor=user(email,"DOCTOR");
        var v=visit(id,actor,true);
        if (!Set.of("COMPLETED","CONSULTATION_COMPLETED","VISIT_COMPLETED").contains(v.status)) throw invalid("Only finalized visits can be amended.");
        if (db.update("""
            insert into record_amendments(record_id,author_user_id,author_name,reason,correction)
            select r.id,?,?,?,? from consultation_sessions s join health_records r on r.id=s.record_id
            where s.appointment_id=? and r.appointment_id=? and r.patient_id=? and r.doctor_id=? and r.hospital_id=?
            """,actor,v.author,reason.strip(),correction.strip(),id,id,v.patient,v.doctor,v.hospital)!=1)
            throw invalid("No finalized consultation available.");
        audit(actor,v.patient,id,"UPDATE","Correction appended");
        notice(v.patientUser,id,"VISIT_AMENDED","An update is available in Medical History.");
        live.appointment(appointments.getAppointmentById(id),null,false);
    }
}

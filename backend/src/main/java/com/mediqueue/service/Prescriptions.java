package com.mediqueue.service;

import com.mediqueue.dto.*;
import com.mediqueue.exception.InvalidOperationException;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

// Callers hold the authorized appointment lock or verify ownership in the patient query.
@Service
@Profile("local & accounts & !beta")
class Prescriptions {
    private final JdbcTemplate db;
    private final JsonMapper json;

    Prescriptions(JdbcTemplate db,JsonMapper json) {
        this.db=db;
        this.json=json;
    }

    record Context(long appointment,LocalDate date,String patient,String healthId,int age,
                   String doctor,String qualification,String specialization,String registration,
                   String hospital,String address) {
        @Override public String toString() { return "Visit [redacted]"; }
    }
    record Document(Context visit,PrescriptionPlan plan) {
        @Override public String toString() { return "Document [redacted]"; }
    }
    record Version(long id,int version,String status,OffsetDateTime issued,OffsetDateTime closed,String reason,
                   Document document) {
        @Override public String toString() { return "Version [redacted]"; }
    }

    Context context(long id) {
        return db.queryForObject("""
            select a.id,a.appointment_date,p.full_name,p.madeasi_health_id,
                extract(year from age(a.appointment_date,p.date_of_birth))::int,d.full_name,d.qualification,
                d.specialization,da.registration,h.name,concat_ws(', ',h.address_line,h.locality,h.city,h.state,h.pincode)
            from appointments a join patients p on p.id=a.patient_id
            join doctors d on d.id=a.doctor_id join doctor_applications da on da.user_id=d.user_id
            join hospitals h on h.id=a.hospital_id where a.id=?
            """,(r,n)->new Context(r.getLong(1),r.getObject(2,LocalDate.class),r.getString(3),r.getString(4),
                r.getInt(5),r.getString(6),r.getString(7),r.getString(8),r.getString(9),r.getString(10),r.getString(11)),id);
    }

    private void insert(long user,int version,Document document) {
        document.plan.forIssue(LocalDate.now(DoctorSchedule.ZONE));
        db.update("""
            insert into prescription_versions(appointment_id,version,author_user_id,content)
            values (?,?,?,cast(? as jsonb))
            """,document.visit.appointment,version,user,json.writeValueAsString(document));
    }

    void issue(long user,long id,ClinicalNote note) {
        insert(user,1,new Document(context(id),note.prescription().withConsultation(note)));
    }

    Map<String,Object> status(long actor,long id) {
        // Author metadata only. Reading prior contents requires a live consented consultation.
        var rows=db.queryForList("""
            select version,status from prescription_versions where appointment_id=? and author_user_id=?
            order by version desc limit 1
            """,id,actor);
        return rows.isEmpty()?Map.of("status","NONE"):rows.getFirst();
    }

    void retire(long actor,long id,int version,String reason,PrescriptionPlan replacement) {
        var rows=db.queryForList("""
            update prescription_versions set status=?,closed_at=now(),closed_by=?,reason=?
            where appointment_id=? and author_user_id=? and version=? and status='ISSUED'
            returning content->'visit'
            """,String.class,replacement==null?"CANCELLED":"SUPERSEDED",actor,reason.strip(),id,actor,version);
        if (rows.isEmpty()) throw new InvalidOperationException("This prescription has changed. Refresh its status.");
        if (replacement!=null)
            insert(actor,version+1,new Document(json.readValue(rows.getFirst(),Context.class),replacement));
    }

    void attach(List<Map<String,Object>> summaries) {
        if (summaries.isEmpty()) return;
        var byVisit=new HashMap<Long,List<Version>>();
        for (var row:summaries) {
            var versions=new ArrayList<Version>();
            row.put("prescriptions",versions);
            if(row.get("appointment_id") instanceof Long id) byVisit.put(id,versions);
        }
        if(byVisit.isEmpty())return;
        // IDs come exclusively from the authorized, finalized timeline query.
        var ids=byVisit.keySet().toArray();
        String slots=String.join(",",Collections.nCopies(ids.length,"?"));
        db.query("select * from prescription_versions where appointment_id in ("+slots+") order by version desc",
                rs->{ byVisit.get(rs.getLong("appointment_id")).add(read(rs)); },ids);
    }

    private Version read(java.sql.ResultSet r) throws java.sql.SQLException {
        return new Version(r.getLong("id"),r.getInt("version"),r.getString("status"),
                r.getObject("issued_at",OffsetDateTime.class),r.getObject("closed_at",OffsetDateTime.class),
                r.getString("reason"),json.readValue(r.getString("content"),Document.class));
    }

    Version forHandoff(long hospital,long appointment,int version) {
        var issued=db.query("""
            select v.* from prescription_versions v
            join appointments a on a.id=v.appointment_id
            join patients p on p.id=a.patient_id
            join doctors d on d.id=a.doctor_id and d.user_id=v.author_user_id and d.hospital_id=a.hospital_id
            join consultation_sessions s on s.appointment_id=a.id
            join health_records r on r.id=s.record_id and r.patient_id=p.id and r.appointment_id=a.id
                and r.hospital_id=a.hospital_id and r.doctor_id=d.id
            where a.hospital_id=? and a.id=? and a.status='CONSULTATION_COMPLETED'
                and p.user_id is null and not p.has_account and a.checked_in_by_user_id is not null
                and v.version=? and v.status='ISSUED'
                and not exists(select from prescription_handoffs ph where ph.version_id=v.id)
            for share of v
            """,(r,i)->read(r),hospital,appointment,version).stream().findFirst()
            .orElseThrow(()->new AccessDeniedException("Prescription unavailable for handoff."));
        if(issued.document().visit().appointment()!=appointment)
            throw new AccessDeniedException("Prescription unavailable for handoff.");
        return issued;
    }

    Version own(long user,long key) {
        return db.query("""
            select v.* from prescription_versions v
            join consultation_sessions s on s.appointment_id=v.appointment_id
            join appointments a on a.id=s.appointment_id and a.status in ('COMPLETED','CONSULTATION_COMPLETED','VISIT_COMPLETED')
            join health_records r on r.id=s.record_id and r.patient_id=a.patient_id and r.appointment_id=a.id
            join patients p on p.id=r.patient_id
            where v.id=? and p.user_id=? for share of v
            """,(r,i)->read(r),key,user).stream().findFirst().orElseThrow(()->new AccessDeniedException("Access denied"));
    }

    Version forAuthorizedPatient(long patientId,long key) {
        return db.query("""
            select v.* from prescription_versions v
            join consultation_sessions s on s.appointment_id=v.appointment_id
            join appointments a on a.id=s.appointment_id and a.status in ('COMPLETED','CONSULTATION_COMPLETED','VISIT_COMPLETED')
            join health_records r on r.id=s.record_id and r.patient_id=a.patient_id and r.appointment_id=a.id
            where v.id=? and r.patient_id=? for share of v
            """,(r,i)->read(r),key,patientId).stream().findFirst().orElseThrow(()->new AccessDeniedException("Access denied"));
    }
}

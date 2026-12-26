package com.mediqueue.service;

import com.mediqueue.dto.ClinicalNote.Diagnostics;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.json.JsonMapper;
import static com.mediqueue.dto.DoctorSchedule.ZONE;

@Service
@Profile("local & !beta")
@Transactional
public class Laboratory {
    private final JdbcTemplate db;
    private final LabAlerts alerts;
    private final FollowUpService followUps;
    private final JsonMapper json;

    public Laboratory(JdbcTemplate db,LabAlerts alerts,FollowUpService followUps,JsonMapper json) {
        this.db=db;
        this.alerts=alerts;
        this.followUps=followUps;
        this.json=json;
    }

    public record Observation(@NotBlank @Size(max=100) String parameter,@NotBlank @Size(max=250) String value,
                              @Size(max=60) String unit,@Size(max=150) String reference) {}
    public record Command(@NotBlank String action,Long reportId, @Size(max=50) String healthId,
                          Boolean verified,LocalDateTime expected,@Min(1) @Max(525600) Integer minutes,
                          @Size(max=1000) String reason,@Size(max=3000) String remarks,
                          @Size(max=100) List<@NotNull @Valid Observation> observations) {}
    record Staff(long user,long hospital,boolean verifier,String name) {}
    record Test(long id,long hospital,long appointment,long doctor,String healthId,String status,
                boolean sample,OffsetDateTime expected,boolean delayed) {}
    record Report(long id,long author,String state,int version,Long verifier) {}

    static AccessDeniedException denied() { return new AccessDeniedException("Laboratory access restricted."); }
    static InvalidOperationException invalid(String message) { return new InvalidOperationException(message); }
    static void require(boolean valid) {
        if (!valid) throw invalid("Invalid transition or stale report. Refresh and check the current status.");
    }
    static String reason(String text) {
        if (text==null || text.isBlank()) throw invalid("Enter a reason or communication details.");
        return text.trim();
    }
    Staff staff(String email) {
        return db.query("""
            select s.user_id,s.hospital_id,s.can_verify and s.approved_by is not null
            and nullif(trim(s.qualification),'') is not null,l.name
            from lab_staff s join users u on u.id=s.user_id join hospital_labs l on l.hospital_id=s.hospital_id
            join hospitals h on h.id=s.hospital_id where lower(u.email)=lower(?) and u.role='LAB_TECHNICIAN'
            and u.is_active and h.is_active and l.active and not s.must_change_password for share of s,u,l,h
            """,(r,n)->new Staff(r.getLong(1),r.getLong(2),r.getBoolean(3),r.getString(4)),email)
            .stream().findFirst().orElseThrow(Laboratory::denied);
    }
    List<Map<String,Object>> catalog(long hospital) {
        return db.queryForList("""
            select c.* from lab_catalog c join hospital_labs l using(hospital_id)
            where c.hospital_id=? and l.active and c.active order by c.category,c.name
            """,hospital);
    }

    void order(long appointment,long record,long actor,Diagnostics plan,Long followUp) {
        var request=db.queryForList("""
            insert into lab_requests(code,patient_id,health_id,hospital_id,doctor_id,appointment_id,record_id,
            reason,priority,instructions)
            select ?,a.patient_id,p.madeasi_health_id,a.hospital_id,a.doctor_id,a.id,?,?,?,?
            from appointments a join patients p on p.id=a.patient_id join hospital_labs l on l.hospital_id=a.hospital_id
            where a.id=? and l.active for share of l
            on conflict(appointment_id) do nothing returning id,hospital_id
            ""","DX-"+UUID.randomUUID().toString().substring(0,13).toUpperCase(Locale.ROOT),record,
            plan.reason(),plan.priority(),plan.instructions(),appointment);
        if (request.isEmpty()) throw invalid("The lab is unavailable or this order already exists.");
        long hospital=(Long)request.getFirst().get("hospital_id");
        for (long catalogId:plan.tests()) {
            var tests=db.queryForList("""
                insert into lab_tests(request_id,hospital_id,catalog_id,name,category,preparation,minutes,sample,expected_at)
                select ?,hospital_id,id,name,category,preparation,minutes,sample,now()+minutes*interval '1 minute'
                from lab_catalog where id=? and hospital_id=? and active for share
                returning id
                """,Long.class,request.getFirst().get("id"),catalogId,hospital);
            if (tests.isEmpty()) throw invalid("Choose active tests from this hospital.");
            long id=tests.getFirst();
            if (plan.reportBased() && plan.required().contains(catalogId))
                db.update("insert into lab_required values(?,?)",followUp,id);
            event(id,actor,"RECOMMENDED",null,null,null);
        }
        alerts.patient(appointment,"LAB_ORDER","Diagnostic tests recommended");
        alerts.refresh(hospital);
    }

    // Always lock the request before reading sibling statuses or changing a report.
    Test lock(long id,long hospital) {
        return db.query("""
            select t.id,t.hospital_id,r.appointment_id,r.doctor_id,r.health_id,t.status,t.sample,t.expected_at,t.delayed
            from lab_tests t join lab_requests r on r.id=t.request_id where t.id=? and t.hospital_id=?
            for update of r,t
            """,(r,n)->new Test(r.getLong(1),r.getLong(2),r.getLong(3),r.getLong(4),r.getString(5),
            r.getString(6),r.getBoolean(7),r.getObject(8,OffsetDateTime.class),r.getBoolean(9)),id,hospital)
            .stream().findFirst().orElseThrow(Laboratory::denied);
    }
    private Report latest(long id) {
        return db.query("""
            select id,author,state,version,verifier from lab_reports where test_id=? order by version desc limit 1 for update
            """,(r,n)->new Report(r.getLong(1),r.getLong(2),r.getString(3),r.getInt(4),(Long)r.getObject(5)),id)
            .stream().findFirst().orElse(null);
    }
    void event(long id,Long actor,String event,OffsetDateTime prior,String reason,Long report) {
        db.update("""
            insert into lab_events(test_id,actor,event,status,previous_estimate,expected_at,reason,report_id)
            select id,?,?,status,?,expected_at,?,? from lab_tests where id=?
            """,actor,event,prior,reason,report,id);
        db.update("""
            insert into audit_logs(actor_user_id,patient_id,target_table,target_record_id,action,details_json)
            select ?,r.patient_id,'lab_tests',t.id,'UPDATE',jsonb_build_object('event',?::text)
            from lab_tests t join lab_requests r on r.id=t.request_id where t.id=?
            """,actor,event,id);
    }

    @Scheduled(fixedDelay=30000)
    public void delays() {
        for (var row:db.queryForList("""
                select id,hospital_id from lab_tests where expected_at<now() and not delayed
                and status not in ('CANCELLED','REPORT_AVAILABLE') order by request_id,id limit 200
                """)) {
            Test test=lock((Long)row.get("id"),(Long)row.get("hospital_id"));
            if (markDelay(test)) alerts.refresh(test.hospital);
        }
    }
    private boolean markDelay(Test t) {
        if (db.update("""
            update lab_tests set delayed=true where id=? and expected_at<now() and not delayed
            and status not in ('CANCELLED','REPORT_AVAILABLE')
            """,t.id)==0) return false;
        event(t.id,null,"DELAY",t.expected,null,null);
        alerts.patient(t.appointment,"LAB_DELAY","Estimated report time has passed");
        return true;
    }

    static String next(String status,boolean sample) {
        return switch(status) {
            case "RECOMMENDED" -> "REGISTERED";
            case "REGISTERED" -> sample?"SAMPLE_COLLECTED":"IN_PROGRESS";
            case "SAMPLE_COLLECTED" -> "IN_PROGRESS";
            default -> "";
        };
    }

    public void act(String email,long id,Command c) {
        Staff s=staff(email);
        Test t=lock(id,s.hospital);
        Report r=latest(id);
        require(!t.status.equals("CANCELLED"));
        boolean delayed=markDelay(t) || t.delayed;
        boolean released=t.status.equals("REPORT_AVAILABLE");
        Long report=r==null?null:r.id;
        String action=c.action;
        switch(action) {
            case "REGISTERED","SAMPLE_COLLECTED","IN_PROGRESS" -> {
                require(action.equals(next(t.status,t.sample)));
                if (action.equals("REGISTERED") && (!Boolean.TRUE.equals(c.verified) || !t.healthId.equalsIgnoreCase(c.healthId)))
                    throw invalid("Confirm identity and enter the patient Health ID.");
                db.update("""
                    update lab_tests set status=?,
                    registered_at=case when ?='REGISTERED' then now() else registered_at end,
                    collected_at=case when ?='SAMPLE_COLLECTED' then now() else collected_at end,
                    started_at=case when ?='IN_PROGRESS' then now() else started_at end,
                    expected_at=case when ? then now()+minutes*interval '1 minute' else expected_at end,
                    delayed=case when ? then false else delayed end where id=?
                    """,action,action,action,action,!t.sample || !action.equals("IN_PROGRESS"),
                    !t.sample || !action.equals("IN_PROGRESS"),id);
                alerts.patient(t.appointment,"LAB_"+action,switch(action) {
                    case "REGISTERED" -> "Laboratory registration confirmed. Check the new estimate";
                    case "SAMPLE_COLLECTED" -> "Sample collected. Check the updated estimate";
                    default -> "Diagnostic processing started";
                });
            }
            case "ESTIMATE" -> {
                require(!released && (c.expected!=null || c.minutes!=null));
                if (delayed) reason(c.reason);
                OffsetDateTime estimate=c.expected!=null?c.expected.atZone(ZONE).toOffsetDateTime():
                        OffsetDateTime.now().plusMinutes(c.minutes);
                require(estimate.isAfter(OffsetDateTime.now()) && !estimate.isEqual(t.expected));
                db.update("update lab_tests set minutes=coalesce(?,minutes),expected_at=?,delayed=false where id=?",
                        c.minutes,estimate,id);
                alerts.patient(t.appointment,"LAB_ESTIMATE","Estimated report availability updated");
            }
            case "CANCEL" -> {
                require(!released && (r==null || r.state.equals("DRAFT")));
                db.update("update lab_tests set status='CANCELLED',delayed=false,cancellation=? where id=?",reason(c.reason),id);
                alerts.patient(t.appointment,"LAB_CANCELLED","A diagnostic test was cancelled. Contact the hospital");
                alerts.doctor(t.appointment,"LAB_CANCELLED","Test cancelled. Review follow-up requirements");
            }
            case "DRAFT" -> {
                require(t.status.equals("IN_PROGRESS") || released);
                if (r==null || r.state.equals("RELEASED")) {
                    require(Objects.equals(c.reportId,report));
                    if (released) {
                        reason(c.reason);
                        if (db.queryForObject("select exists(select from lab_escalations where report_id=? and communicated_at is null)",
                                Boolean.class,r.id))
                            throw invalid("Record direct urgent communication before creating a revision.");
                    }
                    report=db.queryForObject("""
                        insert into lab_reports(test_id,version,author,state) values(?,?,?,'DRAFT') returning id
                        """,Long.class,id,r==null?1:r.version+1,s.user);
                } else {
                    require(r.state.equals("DRAFT") && Objects.equals(c.reportId,report) && s.user==r.author);
                }
                db.update("update lab_reports set observations=?::jsonb,remarks=? where id=?",
                        json.writeValueAsString(c.observations==null?List.of():c.observations),c.remarks,report);
            }
            case "SUBMIT" -> {
                require(r!=null && r.state.equals("DRAFT") && Objects.equals(c.reportId,report) && r.author==s.user);
                require(db.update("""
                    update lab_reports set state='SUBMITTED',completed_at=now() where id=? and
                    (jsonb_array_length(observations)>0 or exists(select from lab_files where report_id=?))
                    """,report,report)==1);
                if (!released) db.update("update lab_tests set status='AWAITING_VERIFICATION' where id=?",id);
            }
            default -> {
                if (!s.verifier || r==null || s.user==r.author) throw denied();
                require(Objects.equals(c.reportId,report));
                verify(s,t,r,c);
            }
        }
        event(id,s.user,action,t.expected,c.reason,report);
        alerts.refresh(t.hospital);
    }

    private void verify(Staff s,Test t,Report r,Command c) {
        switch(c.action) {
            case "RETURN" -> {
                require(r.state.equals("SUBMITTED"));
                db.update("update lab_reports set state='DRAFT',correction=? where id=?",reason(c.reason),r.id);
                if (r.version==1) db.update("update lab_tests set status='IN_PROGRESS' where id=?",t.id);
            }
            case "VERIFY" -> {
                require(r.state.equals("SUBMITTED"));
                db.update("update lab_reports set state='VERIFIED',verifier=?,verified_at=now() where id=?",s.user,r.id);
            }
            case "RELEASE" -> {
                require(r.state.equals("VERIFIED") && s.user==r.verifier);
                db.update("update lab_reports set state='RELEASED',released_at=now() where id=?",r.id);
                db.update("update lab_tests set status='REPORT_AVAILABLE',delayed=false where id=?",t.id);
                String title=r.version==1?"Verified report available":"Revised verified report available";
                String type=r.version==1?"LAB_RELEASED":"LAB_REVISED";
                alerts.patient(t.appointment,type,title);
                alerts.doctor(t.appointment,type,title);
                followUps.evaluate(t.appointment,false);
            }
            case "FLAG" -> {
                require(r.state.equals("VERIFIED") || r.state.equals("RELEASED"));
                require(db.update("""
                    insert into lab_escalations(report_id,flagged_by,reason) values(?,?,?)
                    on conflict do nothing
                    """,r.id,s.user,reason(c.reason))==1);
                alerts.doctor(t.appointment,"LAB_URGENT","Urgent review required. Contact the laboratory directly");
                followUps.evaluate(t.appointment,true);
            }
            case "COMMUNICATE" -> require(db.update("""
                update lab_escalations set communication=?,communicated_by=?,communicated_at=now()
                where report_id=? and communicated_at is null
                """,reason(c.reason),s.user,r.id)==1);
            default -> throw invalid("Unknown laboratory action.");
        }
    }

    public void upload(String email,long test,long report,MultipartFile file) {
        Staff s=staff(email);
        require(!lock(test,s.hospital).status.equals("CANCELLED"));
        Report r=latest(test);
        if (r==null || report!=r.id || r.author!=s.user || !r.state.equals("DRAFT")) throw denied();
        require(db.queryForObject("select count(*) from lab_files where report_id=?",Integer.class,report)<5);
        HospitalDocument checked=HospitalDocument.validate(file);
        db.update("insert into lab_files values(?,?,?,?)",UUID.randomUUID(),report,checked.type(),checked.bytes());
        event(test,s.user,"ATTACH",null,null,report);
    }
}

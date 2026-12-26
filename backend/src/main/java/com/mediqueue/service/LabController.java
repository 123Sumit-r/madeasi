package com.mediqueue.service;

import com.mediqueue.security.DoctorScope;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.json.JsonMapper;
import static com.mediqueue.service.Laboratory.*;

@RestController
@RequestMapping("/api/v1/lab")
@Profile("local & !beta")
@PreAuthorize("hasRole('LAB_TECHNICIAN')")
@Transactional
public class LabController {
    private final Laboratory lab;
    private final JdbcTemplate db;
    private final FamilyMemberService family;
    private final Consultations visits;
    private final DoctorScope scope;
    private final FollowUpService followUps;
    private final JsonMapper json;
    private final LabAlerts alerts;
    private static final String READ="hasAnyRole('LAB_TECHNICIAN','DOCTOR','PATIENT')";

    public LabController(Laboratory lab,JdbcTemplate db,FamilyMemberService family,Consultations visits,
            DoctorScope scope,FollowUpService followUps,JsonMapper json,LabAlerts alerts) {
        this.lab=lab;
        this.db=db;
        this.family=family;
        this.visits=visits;
        this.scope=scope;
        this.followUps=followUps;
        this.json=json;
        this.alerts=alerts;
    }

    private record Reader(long user,long id,boolean staff,Long localHospital) {}

    private Reader access(Principal principal,Long link,Long visit) {
        String email=principal.getName();
        var u=db.queryForMap("select id,role from users where lower(email)=lower(?) and is_active",email);
        long user=(Long)u.get("id");
        return switch((String)u.get("role")) {
            case "LAB_TECHNICIAN" -> new Reader(user,lab.staff(email).hospital(),true,null);
            case "DOCTOR" -> {
                if (visit==null) throw denied();
                var access=visits.authorizedLabPatient(email,visit);
                yield new Reader(user,access.patient(),false,access.hospital());
            }
            case "PATIENT" -> new Reader(user,link==null?
                    db.queryForObject("select id from patients where user_id=?",Long.class,user):
                    (Long)family.requireActiveLinkForMedicalAccess(user,link).get("patient_id"),false,null);
            default -> throw denied();
        };
    }

    private void audit(Reader reader,long patient,long id,String table) {
        db.update("""
            insert into audit_logs(actor_user_id,patient_id,target_table,target_record_id,action)
            values(?,?,?,?,'VIEW')
            """,reader.user,patient,table,id);
    }

    private static final String FIELDS="""
        t.id,t.name,t.category,t.sample,t.minutes,t.preparation,t.status,t.expected_at,t.delayed,
        t.registered_at,t.collected_at,t.started_at,r.ordered_at,r.code,r.instructions,r.appointment_id,
        r.health_id,r.patient_id,p.full_name patient,h.name hospital,d.full_name doctor,l.name lab,l.location,l.hours,l.contact
        """;
    private static final String TABLES="""
        from lab_tests t join lab_requests r on r.id=t.request_id join patients p on p.id=r.patient_id
        join hospitals h on h.id=t.hospital_id join hospital_labs l on l.hospital_id=h.id
        join doctors d on d.id=r.doctor_id
        """;

    public record Lookup(@NotBlank @Pattern(regexp="[0-9+ ()-]{7,20}") String phone) {
        @Override public String toString() { return "Laboratory lookup [redacted]"; }
    }

    @GetMapping("/queue")
    public Map<String,Object> queue(Principal principal) {
        return worklist(principal,"");
    }

    @PostMapping("/queue/search")
    public Map<String,Object> lookup(Principal principal,@Valid @RequestBody Lookup query) {
        return worklist(principal,query.phone().trim());
    }

    private Map<String,Object> worklist(Principal principal,String phone) {
        var staff=lab.staff(principal.getName());
        var tests=db.queryForList("select "+FIELDS+"""
            ,extract(year from age((now() at time zone 'Asia/Kolkata')::date,p.date_of_birth))::int age,
            r.priority,r.reason,t.cancellation,q.id report_id,q.state,q.version,q.author,q.verifier,
            e.flagged_at,e.communicated_at,e.acknowledged_at
            """+TABLES+"""
            join appointments a on a.id=r.appointment_id left join users u on u.id=p.user_id
            left join users b on b.id=a.booked_by_user_id
            left join lateral(select * from lab_reports where test_id=t.id order by version desc limit 1) q on true
            left join lab_escalations e on e.report_id=q.id
            where t.hospital_id=? and (?='' or ? in (u.phone,p.contact_phone,b.phone))
            order by r.priority desc,r.ordered_at desc,t.id
            """,staff.hospital(),phone,phone);
        return Map.of("tests",tests,"staff",staff);
    }

    @PostMapping("/tests/{id}")
    public void action(Principal principal,@PathVariable long id,@Valid @RequestBody Command command) {
        lab.act(principal.getName(),id,command);
    }

    @PostMapping("/tests/{test}/reports/{report}/files")
    public void upload(Principal principal,@PathVariable long test,@PathVariable long report,
                       @RequestParam MultipartFile file) {
        lab.upload(principal.getName(),test,report,file);
    }

    @GetMapping("/tests/{id}/events")
    public List<Map<String,Object>> events(Principal principal,@PathVariable long id) {
        var staff=lab.staff(principal.getName());
        lab.lock(id,staff.hospital());
        return db.queryForList("select * from lab_events where test_id=? order by id desc",id);
    }

    @GetMapping("/records")
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR')")
    public List<Map<String,Object>> records(Principal principal,@RequestParam(required=false) Long link,
                                           @RequestParam(required=false) Long visit) {
        var reader=access(principal,link,visit);
        audit(reader,reader.id,reader.id,"lab_requests");
        var rows=db.queryForList("select "+FIELDS+"""
            ,exists(select from lab_events where test_id=t.id and event='ESTIMATE') revised,
            coalesce((select json_agg(json_build_object('id',q.id,'version',q.version,'released_at',q.released_at)
                order by q.version desc) from lab_reports q where q.test_id=t.id and q.state='RELEASED'),'[]')::text reports
            """+TABLES+" where r.patient_id=? and t.hospital_id=coalesce(?::bigint,t.hospital_id) order by r.ordered_at desc,t.id",reader.id,reader.localHospital);
        for (var row:rows) row.put("reports",json.readTree((String)row.get("reports")));
        return rows;
    }

    private Map<String,Object> report(Reader reader,long report) {
        String restriction=reader.staff?"t.hospital_id=?":"r.patient_id=? and q.state='RELEASED'";
        var row=db.queryForList("select "+FIELDS+"""
            ,q.id report_id,q.state,q.version,q.remarks,q.observations::text,q.completed_at,q.verified_at,q.released_at,
            author.full_name prepared_by,verifier.full_name verified_by
            """+TABLES+"""
            join lab_reports q on q.test_id=t.id join lab_staff author on author.user_id=q.author
            left join lab_staff verifier on verifier.user_id=q.verifier where q.id=? and
            """+restriction+" and t.hospital_id=coalesce(?::bigint,t.hospital_id)",report,reader.id,reader.localHospital).stream().findFirst().orElseThrow(Laboratory::denied);
        audit(reader,(Long)row.get("patient_id"),report,"lab_reports");
        row.put("observations",json.readValue((String)row.get("observations"),Observation[].class));
        row.put("files",db.queryForList("select id,mime from lab_files where report_id=?",report));
        if (reader.staff) row.put("correction",db.queryForObject("select correction from lab_reports where id=?",String.class,report));
        return row;
    }

    @GetMapping("/reports/{id}")
    @PreAuthorize(READ)
    public Map<String,Object> view(Principal principal,@PathVariable long id,@RequestParam(required=false) Long link,
                                   @RequestParam(required=false) Long visit) {
        return report(access(principal,link,visit),id);
    }

    @GetMapping("/reports/{id}/download")
    @PreAuthorize(READ)
    public ResponseEntity<byte[]> download(Principal principal,@PathVariable long id,@RequestParam(required=false) Long link,
            @RequestParam(required=false) Long visit,@RequestParam(required=false) UUID file) {
        var row=report(access(principal,link,visit),id);
        HospitalDocument document;
        if (file!=null) {
            document=db.query("select mime,content from lab_files where id=? and report_id=?",
                    (r,n)->new HospitalDocument(r.getString(1),r.getBytes(2)),file,id).stream().findFirst()
                    .orElseThrow(Laboratory::denied);
        } else {
            if (!"RELEASED".equals(row.get("state"))) throw denied();
            document=new HospitalDocument("application/pdf",LabPdf.render(row));
        }
        String ext=switch(document.type()) { case "image/jpeg" -> ".jpg"; case "image/png" -> ".png"; default -> ".pdf"; };
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.parseMediaType(document.type()))
                .header("Content-Disposition","attachment; filename=report-"+(file==null?id:file)+ext)
                .header("X-Content-Type-Options","nosniff").body(document.bytes());
    }

    private long doctor(Principal p) {
        return db.queryForList("select id from users where lower(email)=lower(?) and role='DOCTOR' and is_active",
                Long.class,p.getName()).stream().findFirst().orElseThrow(Laboratory::denied);
    }

    @GetMapping("/reviews")
    @PreAuthorize("hasRole('DOCTOR')")
    public List<Map<String,Object>> reviews(Principal principal) {
        long doctor=scope.selected(doctor(principal)).orElseThrow(Laboratory::denied).getId();
        return db.queryForList("""
            select r.code,r.appointment_id,p.full_name patient,r.health_id,t.id,t.name,t.status,
            f.status follow_status,x.test_id is not null required,e.report_id,e.reason,e.communication,e.flagged_at
            from lab_requests r join lab_tests t on t.request_id=r.id join patients p on p.id=r.patient_id
            left join follow_up_recommendations f on f.original_appointment_id=r.appointment_id
            left join lab_required x on x.test_id=t.id
            left join lab_reports q on q.test_id=t.id and exists(select from lab_escalations
                where report_id=q.id and acknowledged_at is null)
            left join lab_escalations e on e.report_id=q.id
            where r.doctor_id=? and (f.status='WAITING_FOR_REPORT' or e.report_id is not null)
            order by e.flagged_at desc nulls last,r.id,t.id
            """,doctor);
    }

    public record Review(@NotBlank String action,Long reportId,@NotBlank @Size(max=500) String reason) {}

    @PostMapping("/reviews/{id}")
    @PreAuthorize("hasRole('DOCTOR')")
    public void review(Principal principal,@PathVariable long id,@Valid @RequestBody Review review) {
        long actor=doctor(principal);
        var doctor=scope.selected(actor).orElseThrow(Laboratory::denied);
        var test=lab.lock(id,doctor.getHospital().getId());
        if (test.doctor()!=doctor.getId()) throw denied();
        if ("ACK".equals(review.action)) {
            require(db.update("""
                update lab_escalations set acknowledged_by=?,acknowledged_at=now() where report_id=?
                and communicated_at is not null and acknowledged_at is null
                and exists(select from lab_reports where id=? and test_id=?)
                """,actor,review.reportId,review.reportId,id)==1);
        } else {
            var follow=db.queryForList("""
                select id from follow_up_recommendations where original_appointment_id=?
                and status='WAITING_FOR_REPORT' for update
                """,Long.class,test.appointment()).stream().findFirst().orElseThrow(Laboratory::denied);
            switch(review.action) {
                case "ADD" -> {
                    require(!test.status().equals("CANCELLED"));
                    require(db.update("insert into lab_required values(?,?) on conflict do nothing",follow,id)==1);
                }
                case "REMOVE" -> require(db.update("""
                    delete from lab_required where follow_up_id=? and test_id=?
                    and (select count(*) from lab_required where follow_up_id=?)>1
                    """,follow,id,follow)==1);
                case "EARLIER" -> db.update("update follow_up_recommendations set reason=? where id=?",review.reason,follow);
                default -> throw invalid("Check review action.");
            }
            followUps.evaluate(test.appointment(),"EARLIER".equals(review.action));
        }
        lab.event(id,actor,"REVIEW_"+review.action,null,review.reason,review.action.equals("ACK")?review.reportId:null);
        alerts.refresh(test.hospital());
    }
}

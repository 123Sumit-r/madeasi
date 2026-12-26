package com.mediqueue.service;

import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/lab/admin/{hospital}")
@Profile("local & !beta")
@PreAuthorize("hasRole('HOSPITAL_ADMIN')")
@Transactional
public class LabAdmin {
    private final JdbcTemplate db;
    private final HospitalOperationsService operations;
    private final PasswordEncoder encoder;

    public LabAdmin(JdbcTemplate db,HospitalOperationsService operations,PasswordEncoder encoder) {
        this.db=db;
        this.operations=operations;
        this.encoder=encoder;
    }

    public record Settings(@NotBlank @Size(max=150) String name,@NotBlank @Size(max=250) String location,
            @NotBlank @Size(max=150) String contact,@NotBlank @Size(max=200) String hours,boolean active) {}
    public record Test(Long id,@NotBlank @Size(max=150) String name,@NotBlank @Size(max=100) String category,
            @Size(max=1000) String description,@Size(max=1000) String preparation,
            @Min(1) @Max(525600) int minutes,boolean sample,boolean active) {}
    public record Permission(boolean active,boolean canVerify,@Size(max=300) String qualification,boolean checked) {}

    private long owner(Principal principal,long hospital) {
        return db.queryForList("""
            select u.id from users u join hospitals h on h.admin_user_id=u.id
            where lower(u.email)=lower(?) and u.is_active and h.id=? and h.is_active for share of h
            """,Long.class,principal.getName(),hospital).stream().findFirst()
            .orElseThrow(()->new AccessDeniedException("Hospital access required."));
    }

    private void audit(long user,String table,long id,String event) {
        db.update("""
            insert into audit_logs(actor_user_id,target_table,target_record_id,action,details_json)
            values(?,?,?,'UPDATE',jsonb_build_object('event',?::text))
            """,user,table,id,event);
    }

    @GetMapping
    public Map<String,Object> dashboard(Principal principal,@PathVariable long hospital) {
        owner(principal,hospital);
        return Map.of("settings",db.queryForList("select * from hospital_labs where hospital_id=?",hospital),
                "catalog",db.queryForList("select * from lab_catalog where hospital_id=? order by name",hospital),
                "staff",db.queryForList("""
                    select s.id,s.full_name,s.can_verify,s.qualification,s.must_change_password,u.email,u.phone,u.is_active
                    from lab_staff s join users u on u.id=s.user_id where s.hospital_id=? order by s.id
                    """,hospital),
                "counts",db.queryForMap("""
                    select count(*) filter(where status in ('RECOMMENDED','REGISTERED')) pending,
                    count(*) filter(where status in ('SAMPLE_COLLECTED','IN_PROGRESS','AWAITING_VERIFICATION')) processing,
                    count(*) filter(where status='REPORT_AVAILABLE') completed,
                    count(*) filter(where delayed) delayed from lab_tests where hospital_id=?
                    """,hospital));
    }

    @PutMapping
    public void configure(Principal principal,@PathVariable long hospital,@Valid @RequestBody Settings s) {
        long user=owner(principal,hospital);
        db.update("""
            insert into hospital_labs(hospital_id,name,location,contact,hours,active) values(?,?,?,?,?,?)
            on conflict(hospital_id) do update set name=excluded.name,location=excluded.location,
            hours=excluded.hours,contact=excluded.contact,active=excluded.active
            """,hospital,s.name.trim(),s.location,s.contact,s.hours,s.active);
        audit(user,"hospital_labs",hospital,s.active?"Lab enabled":"Lab disabled");
    }

    @PostMapping("/catalog")
    public long catalog(Principal principal,@PathVariable long hospital,@Valid @RequestBody Test t) {
        long user=owner(principal,hospital);
        var ids=t.id==null ? db.queryForList("""
            insert into lab_catalog(name,category,description,preparation,minutes,sample,active,hospital_id)
            values(?,?,?,?,?,?,?,?) returning id
            """,Long.class,t.name.trim(),t.category.trim(),t.description,t.preparation,t.minutes,t.sample,t.active,hospital)
            : db.queryForList("""
            update lab_catalog set name=?,category=?,description=?,preparation=?,minutes=?,sample=?,active=?
            where hospital_id=? and id=? returning id
            """,Long.class,t.name.trim(),t.category.trim(),t.description,t.preparation,t.minutes,t.sample,t.active,hospital,t.id);
        if (ids.isEmpty()) throw new AccessDeniedException("Unknown test.");
        audit(user,"lab_catalog",ids.getFirst(),"Catalog saved");
        return ids.getFirst();
    }

    @PostMapping("/staff")
    public Map<String,Object> create(Principal principal,@PathVariable long hospital,
            @Valid @RequestBody HospitalOperationsService.CreateReceptionistRequest staff) {
        long user=owner(principal,hospital);
        String password=operations.generateCompliantPassword();
        var ids=db.queryForList("""
            insert into users(email,phone,password_hash,role,is_active,is_verified)
            values(lower(?),?,?,'LAB_TECHNICIAN',true,true) on conflict do nothing returning id
            """,Long.class,staff.email().trim(),staff.phone().trim(),encoder.encode(password));
        if (ids.isEmpty()) throw new InvalidOperationException("Email or phone already registered.");
        Long id=db.queryForObject("""
            insert into lab_staff(user_id,hospital_id,full_name,temporary_expires_at)
            values(?,?,?,now()+interval '24 hours') returning id
            """,Long.class,ids.getFirst(),hospital,staff.fullName().trim());
        audit(user,"lab_staff",id,"Technician created");
        return Map.of("id",id,"temporaryPassword",password);
    }

    @PutMapping("/staff/{id}")
    public void permission(Principal principal,@PathVariable long hospital,@PathVariable long id,
                           @Valid @RequestBody Permission p) {
        long user=owner(principal,hospital);
        if (p.canVerify && (!p.checked || p.qualification==null || p.qualification.isBlank()))
            throw new InvalidOperationException("Check professional qualifications before granting verification.");
        long uid=db.queryForList("""
            select u.id from users u join lab_staff s on s.user_id=u.id
            where s.hospital_id=? and s.id=? and u.role='LAB_TECHNICIAN' for update of u,s
            """,Long.class,hospital,id).stream().findFirst().orElseThrow(()->new AccessDeniedException("Unknown staff."));
        db.update("update users set is_active=? where id=?",p.active,uid);
        db.update("""
            update lab_staff set can_verify=?,qualification=?,approved_by=?,updated_at=now(),
            session_version=session_version+? where id=?
            """,p.canVerify,p.qualification,p.canVerify?user:null,p.active?0:1,id);
        if (!p.active) operations.revoke(uid);
        audit(user,"lab_staff",id,"Active="+p.active+", qualification checked and verification enabled="+p.canVerify);
    }
}

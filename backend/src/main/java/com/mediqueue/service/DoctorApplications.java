package com.mediqueue.service;

import com.mediqueue.account.*;
import com.mediqueue.controller.DoctorApplicationController.*;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.entity.*;
import com.mediqueue.entity.enums.*;
import com.mediqueue.exception.*;
import com.mediqueue.service.HospitalApplications.Status;
import java.time.Year;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.json.JsonMapper;

@Service
@Profile("local & accounts & !beta")
@Transactional
public class DoctorApplications {
    private final JdbcTemplate db;
    private final JsonMapper json;
    private final UserService users;
    private final EmailVerification verification;
    private final DoctorCalendar calendar;
    private final LiveUpdates live;
    private final AppointmentService appointments;
    private final NotificationService notifications;

    public DoctorApplications(JdbcTemplate db,JsonMapper json,UserService users,EmailVerification verification,
            DoctorCalendar calendar,LiveUpdates live,NotificationService notifications,AppointmentService appointments) {
        this.appointments=appointments;
        this.db=db;
        this.json=json;
        this.users=users;
        this.verification=verification;
        this.calendar=calendar;
        this.live=live;
        this.notifications=notifications;
    }

    private static InvalidOperationException invalid(String message) { return new InvalidOperationException(message); }
    private static AccessDeniedException denied() { return new AccessDeniedException("Not authorized"); }
    private User actor(String email) {
        return users.findByEmail(email).filter(User::getIsActive).orElseThrow(DoctorApplications::denied);
    }

    private long owner(long hospital,Long expected) {
        var owners=db.queryForList("select admin_user_id from association_hospitals where id=? for share",
                Long.class,hospital);
        if (owners.isEmpty() || owners.getFirst()==null || expected!=null && !expected.equals(owners.getFirst()))
            throw denied();
        return owners.getFirst();
    }

    public List<Map<String,Object>> hospitals(String query,String city) {
        return db.queryForList("""
                select h.id,h.name,h.city,h.locality,h.is_demo,h.address_line,h.state,h.pincode,
                    h.hospital_type,h.opening_hours,
                    (select string_agg(distinct s.department, ', ' order by s.department)
                     from hospital_services s where s.hospital_id=h.id and s.is_available) departments
                from association_hospitals e join hospitals h on h.id=e.id
                where (?='' or lower(trim(h.city))=lower(?))
                  and strpos(lower(concat_ws(' ',h.name,h.city,h.locality,h.state,h.pincode,h.address_line)),lower(?))>0
                order by lower(h.city),lower(h.name),h.id
                """,city.strip(),city.strip(),query.strip());
    }

    public String invite(String email,long hospital,Invite i) {
        long admin=owner(hospital,actor(email).getId());
        String address=i.email().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(address))
            throw invalid("Registered doctors can request another hospital from their dashboard.");
        db.update("""
                update doctor_invitations set revoked=true where hospital_id=? and email=?
                and used_at is null and expires_at<=now()
                """,hospital,address);
        String token=ActionTokens.issue();
        db.update("""
                insert into doctor_invitations(hospital_id,email,full_name,department,specialization,message,token_hash)
                values (?,?,?,?,?,?,?)
                """,hospital,address,i.name().strip(),i.department().strip(),i.specialization().strip(),i.message(),ActionTokens.digest(token));
        audit(admin,null,"UPDATE","Invitation created for hospital "+hospital);
        notify(admin,"Doctor invitation created for "+i.name()+". It expires in 48 hours.",null);
        return token;
    }

    public void deliveryFailed(String email,String token) {
        long admin=actor(email).getId();
        db.update("update doctor_invitations set revoked=true where token_hash=? and used_at is null",
                ActionTokens.digest(token));
        audit(admin,null,"UPDATE","Invitation delivery failed");
        notify(admin,"Invitation delivery failed. Check the provider before retrying.",null);
    }

    public void register(Account a) {
        if (!a.password().equals(a.confirmation())) throw invalid("Passwords must match.");
        String address=a.email().toLowerCase(Locale.ROOT);
        Long hospital=null;
        if (a.token()!=null) {
            hospital=db.queryForList("""
                    select hospital_id from doctor_invitations where email=? and token_hash=? and used_at is null
                    and not revoked and expires_at>clock_timestamp() for update
                    """,Long.class,address,ActionTokens.digest(a.token())).stream().findFirst()
                    .orElseThrow(()->invalid("Invalid, expired or already used invitation. Check the email address."));
            owner(hospital,null);
        }
        var user=new User();
        user.setRole(UserRole.DOCTOR);
        user.setEmail(address);
        user.setPhone(a.mobile().replaceFirst("^\\+91",""));
        user.setPasswordHash(a.password());
        long id=users.createUser(user).getId();
        db.update("insert into doctor_applications(user_id,full_name) values (?,?)",id,a.name().strip());
        if (hospital!=null) {
            if (db.update("""
                    update doctor_invitations set used_at=clock_timestamp(),accepted_by=? where token_hash=?
                    and used_at is null and expires_at>clock_timestamp()
                    """,id,ActionTokens.digest(a.token()))!=1) throw invalid("Invitation expired.");
            notify(owner(hospital,null),"Doctor invitation accepted. Awaiting professional details.",null);
        }
        history(id,null,id,"DRAFT",hospital==null?"Account created":"Hospital invitation accepted");
        verification.verifyAfterCommit(address);
    }

    private record State(Status status,long revision,boolean eligible) {}
    private State lock(long user) {
        return db.query("""
                select a.status,a.revision,u.is_active and u.email_verified_at is not null
                from doctor_applications a join users u on u.id=a.user_id where a.user_id=?
                for update of a for share of u
                """,(r,n)->new State(Status.valueOf(r.getString(1)),r.getLong(2),r.getBoolean(3)),user)
                .stream().findFirst().orElseThrow(DoctorApplications::denied);
    }

    static void validateProfessional(Details d) {
        int year=Year.now(DoctorSchedule.ZONE).getValue();
        String key=d.registration().replaceAll("[^a-zA-Z0-9]","");
        if (key.length()<4 || !key.matches(".*[0-9].*") || d.authority().replaceAll("[^a-zA-Z]","").length()<2)
            throw invalid("Check the registration authority and number. Include at least four letters or digits and one digit.");
        if (d.year()>year || year-d.year()>80 || d.experience()>year-d.year()+1)
            throw invalid("Check the registration year and years of experience.");
        for (String text:List.of(d.qualification(),d.specialization(),d.languages(),d.conditions(),d.services(),d.biography()))
            if (text.codePoints().noneMatch(Character::isLetter)) throw invalid("Enter descriptive professional details.");
    }

    private State editable(long id,long revision,boolean submitting) {
        var state=lock(id);
        if (!state.eligible || state.revision!=revision ||
                !(state.status==Status.DRAFT || state.status==Status.CHANGES_REQUESTED ||
                        submitting && state.status==Status.APPROVED))
            throw invalid("This application is locked or changed. Refresh before submitting.");
        return state;
    }

    private boolean invited(long id,Site site) {
        var invited=db.queryForList("select hospital_id from doctor_invitations where accepted_by=?",Long.class,id);
        if (!invited.isEmpty() && invited.getFirst()!=site.hospitalId()) throw denied();
        return !invited.isEmpty();
    }

    public void saveDraft(String email,long revision,Details d) {
        long id=actor(email).getId();
        var state=editable(id,revision,false);
        if (d.photo()!=null) throw invalid("Attach your photo with the final documents.");
        validateProfessional(d);
        if (d.site()!=null) {
            if (state.status!=Status.DRAFT) throw invalid("Manage hospitals separately.");
            invited(id,d.site());
            owner(d.site().hospitalId(),null);
            var schedule=d.site().schedule();
            schedule.validate();
            if (schedule.revision()!=0 || schedule.week().isEmpty()) throw invalid("Choose working days.");
        }
        db.update("""
                update doctor_applications set onboarding_draft=cast(? as jsonb),revision=revision+1,updated_at=now()
                where user_id=?
                """,json.writeValueAsString(d),id);
    }

    public void submit(String email,long revision,Details d,MultiValueMap<String,MultipartFile> files,byte[] photo) {
        long id=actor(email).getId();
        var state=editable(id,revision,true);
        validateProfessional(d);
        if (Boolean.TRUE.equals(db.queryForObject("""
                select exists(select from doctors d where not exists
                 (select from doctor_applications a where a.user_id=d.user_id)
                 and regexp_replace(upper(d.medical_license_no),'[^A-Z0-9]','','g')=
                     regexp_replace(upper(?),'[^A-Z0-9]','','g'))
                """,Boolean.class,d.registration()))) throw new DuplicateResourceException("Registration already exists.");
        db.update("""
                update doctor_applications set onboarding_draft=null,authority=?,registration=?,registered_year=?,additional=?,services=?
                where user_id=?
                """,d.authority().strip(),d.registration().strip(),d.year(),d.additional(),d.services(),id);
        upload(id,revision+1,files,d.additional()!=null && !d.additional().isBlank());
        if (state.status==Status.DRAFT) {
            if (d.site()==null) throw invalid("Select a hospital.");
            createSite(id,d.site(),d,invited(id,d.site()));
        } else {
            if (d.site()!=null) throw invalid("Manage hospitals separately.");
            db.update("""
                    update doctors set medical_license_no=?,specialization=?,qualification=?,experience_years=?,
                    conditions_treated=?,updated_at=now() where user_id=?
                    """,d.registration().strip(),d.specialization(),d.qualification(),d.experience(),d.conditions(),id);
        }
        db.update("""
                update doctor_profile_details set biography=?,languages=?,photo_jpeg=coalesce(?,photo_jpeg)
                where doctor_id in (select id from doctors where user_id=?)
                """,d.biography(),d.languages(),photo,id);
        change(id,id,Status.PENDING_VERIFICATION,state.status==Status.APPROVED,state.status==Status.APPROVED?
                "Credentials changed. New review required.":"Professional details submitted");
        for (long admin:db.queryForList("select id from users where role='SYSTEM_ADMIN' and is_active",Long.class))
            notify(admin,"Doctor application #"+id+" is ready for review.",null);
    }

    private void upload(long id,long revision,MultiValueMap<String,MultipartFile> files,boolean specialist) {
        for (var entry:files.entrySet()) {
            String kind=entry.getKey();
            if (kind.equals("details")) continue;
            if (!Set.of("registration","degree","specialty","experience","support1","support2").contains(kind)
                    || entry.getValue().size()!=1) throw invalid("Invalid document category.");
            var doc=HospitalDocument.validate(entry.getValue().getFirst());
            db.update("insert into doctor_documents(user_id,kind,media_type,content,revision) values(?,?,?,?,?)",
                    id,kind,doc.type(),doc.bytes(),revision);
        }
        var kinds=db.queryForList("select distinct kind from doctor_documents where user_id=?",String.class,id);
        if (!kinds.containsAll(List.of("registration","degree")) || specialist && !kinds.contains("specialty"))
            throw invalid("Attach registration and degree certificates, plus evidence for additional specializations.");
    }

    public HospitalDocument document(String email,long id) {
        var user=actor(email);
        var doc=db.query("""
                select media_type,content from doctor_documents where id=? and (user_id=? or ?)
                """,(r,n)->new HospitalDocument(r.getString(1),r.getBytes(2)),id,user.getId(),user.getRole()==UserRole.SYSTEM_ADMIN)
                .stream().findFirst().orElseThrow(DoctorApplications::denied);
        audit(user.getId(),null,"VIEW","Document "+id);
        return doc;
    }

    public void join(String email,Site site) {
        long id=actor(email).getId();
        var state=lock(id);
        if (!state.eligible || !Set.of(Status.APPROVED,Status.PENDING_VERIFICATION,Status.UNDER_REVIEW).contains(state.status))
            throw invalid("Submit your professional application first.");
        createSite(id,site,null,false);
    }

    private void createSite(long user,Site site,Details details,boolean invited) {
        long admin=owner(site.hospitalId(),null);
        if (site.schedule().week().isEmpty()) throw invalid("Choose working days.");
        String status=invited?"PENDING_APPROVAL":"REQUESTED";
        long doctor=db.queryForObject("""
                insert into doctors(user_id,hospital_id,full_name,medical_license_no,specialization,qualification,
                    experience_years,conditions_treated,department,consultation_fee,association_status)
                select a.user_id,?,a.full_name,a.registration,coalesce(?,d.specialization),coalesce(?,d.qualification),
                    coalesce(?,d.experience_years),coalesce(?,d.conditions_treated),?,?,?
                from doctor_applications a left join doctors d on d.user_id=a.user_id
                where a.user_id=? order by d.id limit 1 returning id
                """,Long.class,site.hospitalId(),details==null?null:details.specialization(),
                details==null?null:details.qualification(),details==null?null:details.experience(),
                details==null?null:details.conditions(),site.department(),site.fee(),status,user);
        calendar.save(doctor,site.schedule());
        if (details==null) db.update("""
                update doctor_profile_details p set biography=s.biography,languages=s.languages,photo_jpeg=s.photo_jpeg
                from doctor_profile_details s where p.doctor_id=? and s.doctor_id=(select min(id) from doctors where user_id=?)
                """,doctor,user);
        history(user,doctor,user,status,"Hospital association submitted");
        notify(admin,"Association request for doctor #"+doctor+" awaits your decision.",null);
    }

    static boolean allows(String from,String to) {
        return switch(from) {
            case "REQUESTED","PENDING_APPROVAL" -> Set.of("ACTIVE","REJECTED").contains(to);
            case "ACTIVE" -> Set.of("SETTINGS","INACTIVE").contains(to);
            case "INACTIVE" -> to.equals("ACTIVE");
            default -> false;
        };
    }

    public void assign(String email,long hospital,long doctor,Assignment a) {
        long admin=owner(hospital,actor(email).getId());
        if (db.queryForList("select id from doctors where hospital_id=? and id=?",hospital,doctor).isEmpty()) throw denied();
        calendar.lockSites(doctor);
        var row=db.queryForMap("select user_id,association_status,association_revision from doctors where id=?",doctor);
        long user=(long)row.get("user_id");
        if (!a.revision().equals(row.get("association_revision")) || !allows((String)row.get("association_status"),a.status()))
            throw invalid("Invalid or stale association decision. Refresh the list.");
        if (a.schedule()!=null) calendar.save(doctor,a.schedule());
        if (a.status().equals("ACTIVE")) calendar.checkSites(doctor,calendar.read(doctor));
        db.update("""
                update doctors set association_status=case when ?='SETTINGS' then association_status else ? end,
                association_revision=association_revision+1,department=?,consultation_fee=?,updated_at=now() where id=?
                """,a.status(),a.status(),a.department().strip(),a.fee(),doctor);
        history(user,doctor,admin,a.status(),a.reason());
        if (a.status().equals("INACTIVE")) affected(doctor);
        if (a.status().equals("ACTIVE")) activated(doctor,user,admin);
        live.doctor(doctor,null,true);
    }

    public void cancel(String email,long hospital,long doctor,long visit,Cancellation request) {
        long admin=owner(hospital,actor(email).getId());
        calendar.lockVisit(visit);
        var candidates=db.queryForList("""
                select coalesce(a.booked_by_user_id,p.user_id) as user_id from appointments a join patients p on p.id=a.patient_id
                join doctors d on d.id=a.doctor_id and d.hospital_id=a.hospital_id
                where a.hospital_id=? and a.doctor_id=? and a.id=? and d.association_status='INACTIVE'
                and d.association_revision=? and a.status in ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED','EMERGENCY_LEAVE')
                and a.appointment_date>=(now() at time zone 'Asia/Kolkata')::date
                """,Long.class,hospital,doctor,visit,request.revision());
        if (candidates.isEmpty()) throw invalid("Refresh the listing before cancelling an eligible visit.");
        appointments.cancelAppointment(visit);
        audit(admin,null,"UPDATE","Inactive listing "+doctor+" cancelled visit "+visit);
        if(candidates.getFirst()!=null) notify(candidates.getFirst(),"Appointment #"+visit+" cancelled. "+request.reason().strip(),visit);
    }

    public void decide(String email,long id,Decision d) {
        var reviewer=actor(email);
        if (reviewer.getRole()!=UserRole.SYSTEM_ADMIN || reviewer.getId()==id) throw denied();
        var state=lock(id);
        if (state.revision!=d.revision() || !state.status.allows(d.status()) ||
                !state.eligible && d.status()!=Status.SUSPENDED)
            throw invalid("Invalid transition, stale revision or unconfirmed account.");
        change(id,reviewer.getId(),d.status(),d.status()==Status.SUSPENDED,d.reason().strip());
    }

    private void change(long user,long actor,Status status,boolean pause,String reason) {
        var sites=db.queryForList("""
                select d.id,h.admin_user_id,d.association_status from doctors d join hospitals h on h.id=d.hospital_id
                where d.user_id=? order by d.id for update of d
                """,user);
        db.update("""
                update doctor_applications set status=?,revision=revision+1,updated_at=now(),
                submitted_at=case when ? then now() else submitted_at end where user_id=?
                """,status.name(),status==Status.PENDING_VERIFICATION,user);
        history(user,null,actor,status.name(),reason);
        for (var site:sites) {
            long doctor=(long)site.get("id");
            long admin=(long)site.get("admin_user_id");
            if (!"REJECTED".equals(site.get("association_status")))
                notify(admin,"Professional review for doctor #"+doctor+" · "+status,null);
            if (status==Status.APPROVED) activated(doctor,user,admin);
            if (pause)
                affected(doctor);
            live.doctor(doctor,null,true);
        }
    }

    private void activated(long doctor,long user,long admin) {
        if (!db.queryForList("select id from operational_doctors where id=?",doctor).isEmpty()) {
            notify(user,"Doctor access enabled for listing #"+doctor+". Check your calendar.",null);
            notify(admin,"Doctor #"+doctor+" activated.",null);
        }
    }

    private static final String OPEN=" status in ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED','EMERGENCY_LEAVE') ";
    private void affected(long doctor) {
        for (var visit:db.queryForList("select a.id,coalesce(a.booked_by_user_id,p.user_id) as user_id from appointments a join patients p on p.id=a.patient_id "+
                "where a.doctor_id=? and a.appointment_date>=(now() at time zone 'Asia/Kolkata')::date and "+OPEN,doctor))
            if (visit.get("user_id") instanceof Number uid) {
                notify(uid.longValue(),"Doctor availability changed. Contact the hospital to confirm appointment #"+
                        visit.get("id")+". Your booking has been retained.",(long)visit.get("id"));
            }
    }

    private void history(long user,Long doctor,long actor,String status,String reason) {
        db.update("insert into doctor_history(user_id,doctor_id,actor_id,status,reason) values(?,?,?,?,?)",
                user,doctor,actor,status,reason);
        audit(actor,user,"UPDATE",(doctor==null?"Professional review":"Listing "+doctor)+" "+status);
        notify(user,(doctor==null?"Professional review":"Hospital listing #"+doctor)+" · "+status+" · "+reason,null);
    }

    private void audit(long actor,Long user,String action,String event) {
        db.update("""
                insert into audit_logs(actor_user_id,target_table,target_record_id,action,details_json)
                values(?,'doctor_applications',?,?,jsonb_build_object('event',cast(? as text)))
                """,actor,user,action,event);
    }

    private void notify(long recipient,String message,Long visit) {
        var n=new Notification();
        n.setNotificationType("DOCTOR_APPLICATION");
        n.setChannel(NotificationChannel.IN_APP);
        n.setStatus(NotificationStatus.DELIVERED);
        n.setRecipientAddress("user:"+recipient);
        n.setSubject("Doctor availability and registration");
        n.setMessageBody(message);
        notifications.createNotification(n,recipient,visit);
    }

    public List<Map<String,Object>> list(String email,String q,String specialization,String city,String hospital,String status,int page) {
        audit(actor(email).getId(),null,"VIEW","Application list");
        return db.queryForList("""
                select a.user_id,a.full_name,a.registration,a.status,a.updated_at,d.specialization,
                string_agg(h.name,', ' order by h.name) as hospital from doctor_applications a
                left join doctors d on d.user_id=a.user_id left join hospitals h on h.id=d.hospital_id
                where strpos(lower(concat_ws(' ',a.full_name,a.registration)),lower(?))>0
                and strpos(lower(coalesce(d.specialization,'')),lower(?))>0
                and strpos(lower(coalesce(h.city,'')),lower(?))>0 and strpos(lower(coalesce(h.name,'')),lower(?))>0
                and (?='' or a.status=?) group by a.user_id,d.specialization order by a.updated_at desc,a.user_id
                limit 25 offset ?
                """,q,specialization,city,hospital,status,status,Math.max(0L,page*25L));
    }

    public Map<String,Object> review(String email,long id) {
        audit(actor(email).getId(),id,"VIEW","Application details");
        return details(id);
    }

    public Map<String,Object> mine(String email) {
        long id=actor(email).getId();
        var result=details(id);
        db.query("select onboarding_draft from doctor_applications where user_id=? and onboarding_draft is not null",
                rs->{
                    var draft=json.readValue(rs.getString(1),Details.class);
                    result.put("draft",draft);
                    if (draft.site()!=null) {
                        var hospitals=db.queryForList("select h.name from hospitals h join association_hospitals e on e.id=h.id where h.id=?",
                                String.class,draft.site().hospitalId());
                        if (hospitals.isEmpty()) result.put("hospitalUnavailable",true);
                        else result.put("draftHospital",hospitals.getFirst());
                    }
                },id);
        return result;
    }

    private Map<String,Object> details(long id) {
        var rows=db.queryForList("""
                select a.user_id,a.full_name,a.authority,a.registration,a.registered_year,a.additional,a.services,
                a.status,a.revision,a.submitted_at,a.updated_at,u.email,u.phone
                from doctor_applications a join users u on u.id=a.user_id
                where a.user_id=? for share of a
                """,id);
        var result=rows.isEmpty()?new HashMap<String,Object>():rows.getFirst();
        result.put("sites",sites("d.user_id=?",id));
        result.put("invitation",db.queryForList("""
                select i.hospital_id,h.name,i.department,i.specialization,i.message from doctor_invitations i
                join hospitals h on h.id=i.hospital_id where accepted_by=?
                """,id));
        result.put("documents",db.queryForList("""
                select id,kind,revision,uploaded_at,media_type from doctor_documents where user_id=? order by id desc
                """,id));
        result.put("history",db.queryForList("""
                select x.status,x.reason,x.created_at,x.actor_id,u.role,h.name as hospital from doctor_history x
                join users u on u.id=x.actor_id left join doctors d on d.id=x.doctor_id
                left join hospitals h on h.id=d.hospital_id where x.user_id=? order by x.id desc
                """,id));
        return result;
    }

    private List<Map<String,Object>> sites(String where,long key) {
        return db.queryForList("""
                select d.id,d.full_name,d.department,d.specialization,d.qualification,d.experience_years,d.conditions_treated,
                d.consultation_fee,d.is_available,d.association_status,d.association_revision,
                h.name,h.city,h.id hospital_id,p.languages,p.biography,p.schedule::text as schedule,
                coalesce(a.status,'LEGACY') as verification,o.id is not null as operational,
                (select count(*) from appointments where doctor_id=d.id and appointment_date>=(now() at time zone 'Asia/Kolkata')::date and
                """+OPEN+"""
                ) as upcoming from doctors d join hospitals h on h.id=d.hospital_id
                left join doctor_applications a on a.user_id=d.user_id
                left join doctor_profile_details p on p.doctor_id=d.id left join operational_doctors o on o.id=d.id
                where
                """+where+" order by d.id",key);
    }

    public Map<String,Object> roster(String email,long hospital) {
        long admin=owner(hospital,actor(email).getId());
        audit(admin,null,"VIEW","Hospital doctor roster "+hospital);
        return Map.of("sites",sites("d.hospital_id=?",hospital),"affected",db.queryForList("""
                select a.id,a.doctor_id,a.appointment_date,a.slot_time,a.status from appointments a
                join doctors d on d.id=a.doctor_id and d.hospital_id=a.hospital_id
                where a.hospital_id=? and d.association_status='INACTIVE'
                and a.appointment_date>=(now() at time zone 'Asia/Kolkata')::date
                and a.status in ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED','EMERGENCY_LEAVE') order by a.appointment_date,a.slot_time
                """,hospital),"invitations",db.queryForList("""
                select id,full_name,department,specialization,expires_at,'INVITED' as association_status
                from doctor_invitations where hospital_id=? and used_at is null and not revoked and expires_at>now()
                order by id desc
                """,hospital));
    }
}

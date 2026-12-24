package com.mediqueue.service;

import com.mediqueue.account.EmailVerification;
import com.mediqueue.controller.HospitalApplicationController.*;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.*;
import com.mediqueue.exception.*;
import java.time.Year;
import java.util.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("local & accounts & !beta")
@Transactional
public class HospitalApplications {
    public enum Status {
        DRAFT, PENDING_VERIFICATION, UNDER_REVIEW, CHANGES_REQUESTED, APPROVED, REJECTED, SUSPENDED;

        boolean allows(Status next) {
            return switch (this) {
                case PENDING_VERIFICATION -> next==UNDER_REVIEW;
                case UNDER_REVIEW -> next==APPROVED || next==REJECTED || next==CHANGES_REQUESTED;
                case APPROVED -> next==SUSPENDED;
                case SUSPENDED -> next==APPROVED;
                default -> false;
            };
        }
    }

    private final JdbcTemplate db;
    private final UserService users;
    private final HospitalService hospitals;
    private final EmailVerification verification;
    private final NotificationService notifications;
    private final ApplicationEventPublisher events;
    private final AppointmentService appointments;
    private final DoctorCalendar calendar;

    public HospitalApplications(JdbcTemplate db,UserService users,HospitalService hospitals,
            EmailVerification verification,NotificationService notifications,ApplicationEventPublisher events,
            AppointmentService appointments, DoctorCalendar calendar) {
        this.db=db;
        this.users=users;
        this.hospitals=hospitals;
        this.verification=verification;
        this.notifications=notifications;
        this.events=events;
        this.appointments=appointments;
        this.calendar=calendar;
    }

    private static InvalidOperationException invalid(String message) {
        return new InvalidOperationException(message);
    }

    private User actor(String email) {
        return users.findByEmail(email).filter(User::getIsActive)
                .orElseThrow(()->new AccessDeniedException("Inactive account"));
    }

    public void register(Details input, Account account, boolean draft, MultiValueMap<String,MultipartFile> files) {
        if (!account.password().equals(account.confirmation())) throw invalid("Passwords must match.");
        User user = new User();
        user.setRole(UserRole.HOSPITAL_ADMIN);
        user.setEmail(account.adminEmail().toLowerCase(Locale.ROOT));
        user.setPhone(account.mobile().replaceFirst("^\\+91",""));
        user.setPasswordHash(account.password());
        user=users.createUser(user);

        Hospital h=new Hospital();
        h.setName(input.name().trim());
        h.setRegistrationNumber(input.registration().toUpperCase(Locale.ROOT));
        h.setHospitalType(input.hospitalType());
        h.setPhone(input.phone());
        h.setCity(input.city());
        h.setAddressLine(input.address());
        h.setPincode(input.pin());
        h.setState(input.state());
        h.setIsActive(false);
        long id=hospitals.registerHospital(h,user.getId()).getId();
        write(id,input,false);
        upload(id,files,!draft);
        change(id,user.getId(),user.getId(),draft ? Status.DRAFT : Status.PENDING_VERIFICATION,
                draft ? "Draft saved" : "Application submitted");
        verification.verifyAfterCommit(user.getEmail());
    }

    private record State(long id,long owner,Status status,long revision,boolean verified,boolean active) {}
    private State lock(long id,long revision) {
        var state=db.query("""
                select h.id,h.admin_user_id,h.application_status,h.revision,u.email_verified_at is not null,u.is_active
                from hospitals h join users u on u.id=h.admin_user_id
                where h.id=? and h.application_status is not null for update of h for share of u
                """,(rs,i)->new State(rs.getLong(1),rs.getLong(2),Status.valueOf(rs.getString(3)),
                rs.getLong(4),rs.getBoolean(5),rs.getBoolean(6)),id).stream().findFirst()
                .orElseThrow(()->new ResourceNotFoundException("Application","id",id));
        if (state.revision!=revision) throw invalid("This application has changed. Refresh and try again.");
        return state;
    }

    private Optional<Long> owned(long user) {
        return db.queryForList("select id from hospitals where admin_user_id=? and application_status is not null",
                Long.class,user).stream().findFirst();
    }

    public void save(String email,long revision,Details d,MultiValueMap<String,MultipartFile> files) {
        long owner=actor(email).getId();
        long id=owned(owner).orElseThrow(()->new AccessDeniedException("No application"));
        State current=lock(id,revision);
        if (current.owner!=owner || !current.verified) throw new AccessDeniedException("Not authorized");
        if (current.status==Status.APPROVED) {
            if (files.keySet().stream().anyMatch(k->!k.equals("details"))) throw invalid("Documents are locked.");
            write(id,d,true);
            db.update("update hospitals set revision=revision+1 where id=?",id);
            audit(owner,id,"UPDATE","Profile updated");
        } else {
            if (current.status!=Status.CHANGES_REQUESTED && current.status!=Status.DRAFT)
                throw invalid("This application is locked.");
            write(id,d,false);
            upload(id,files,true);
            change(id,owner,owner,Status.PENDING_VERIFICATION,
                    current.status==Status.DRAFT ? "Application submitted" : "Corrections submitted");
        }
    }

    private void write(long id,Details d,boolean approved) {
        if (d.established()>Year.now().getValue()) throw invalid("Check the establishment year.");
        String key=d.registration().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]","");
        if (key.length()<4 || !key.matches(".*[0-9].*")) throw invalid("Use at least four letters or digits including a number.");
        if (d.opens().equals(d.closes())) throw invalid("Enter distinct opening and closing times.");
        if ((d.latitude()==null)!=(d.longitude()==null)) throw invalid("Provide both coordinates or neither.");
        if (!approved) {
            db.update("""
                    update hospitals set name=?,hospital_type=?,registration_number=?,established=?,representative=?,
                        address_line=?,city=?,state=?,locality=?,pincode=?,latitude=?,longitude=? where id=?
                    """,d.name().trim(),d.hospitalType().name(),d.registration().toUpperCase(Locale.ROOT),d.established(),
                    d.representative().trim(),d.address().trim(),d.city().trim(),d.state().trim(),d.locality().trim(),
                    d.pin(),d.latitude(),d.longitude(),id);
            // Only unpublished applications can replace the initial service list.
            db.update("delete from hospital_services where hospital_id=?",id);
            var names=new TreeSet<String>(String.CASE_INSENSITIVE_ORDER);
            for (String raw:d.departments().split(",",-1)) {
                String name=raw.trim();
                if (name.isEmpty() || name.length()>120 || !names.add(name) || names.size()>30)
                    throw invalid("Enter 1 to 30 distinct departments separated by commas.");
                db.update("insert into hospital_services(hospital_id,department,service_name) values(?,?,?)",id,name,name);
            }
        }
        db.update("""
                update hospitals set description=?,opening_hours=?,emergency_available=?,email=?,phone=?,website=?,
                    updated_at=now() where id=?
                """,d.description().trim(),d.opens()+" - "+d.closes(),d.emergency(),d.email(),d.phone(),d.website(),id);
    }

    private void upload(long id,MultiValueMap<String,MultipartFile> files,boolean submit) {
        for (var entry:files.entrySet()) {
            String kind=entry.getKey();
            if (kind.equals("account") || kind.equals("details")) continue;
            if ((!HospitalDocument.REQUIRED.contains(kind) && !HospitalDocument.OPTIONAL.contains(kind))
                    || entry.getValue().size()!=1) throw invalid("Invalid document category.");
            var doc=HospitalDocument.validate(entry.getValue().getFirst());
            db.update("""
                    insert into hospital_documents(hospital_id,kind,media_type,content) values(?,?,?,?)
                    on conflict(hospital_id,kind) do update set media_type=excluded.media_type,
                        content=excluded.content,uploaded_at=now()
                    """,id,kind,doc.type(),doc.bytes());
        }
        if (submit && !db.queryForList("select kind from hospital_documents where hospital_id=?",String.class,id)
                .containsAll(HospitalDocument.REQUIRED)) throw invalid("Attach the certificate, licence and authorization.");
    }

    public void decide(String email,long id,Decision decision) {
        User reviewer=actor(email);
        State current=lock(id,decision.revision());
        if (reviewer.getRole()!=UserRole.SYSTEM_ADMIN || current.owner==reviewer.getId())
            throw new AccessDeniedException("Independent reviewer required");
        if (!current.status.allows(decision.status())) throw invalid("This transition is unavailable.");
        if (decision.status()!=Status.SUSPENDED && (!current.active || !current.verified))
            throw invalid("An active representative with a verified email is required.");
        change(id,current.owner,reviewer.getId(),decision.status(),decision.reason().trim());
    }

    public void cancel(String email,long id,long visit,Cancellation request) {
        User reviewer=actor(email);
        calendar.lockVisit(visit);
        State current=lock(id,request.revision());
        if (current.status!=Status.SUSPENDED || current.owner==reviewer.getId())
            throw invalid("Refresh the suspended application before changing a visit.");
        var appointment=appointments.getAppointmentById(visit);
        if (appointment.getHospital().getId()!=id || !Set.of(AppointmentStatus.CONFIRMED,AppointmentStatus.BOOKED,
                AppointmentStatus.CHECKED_IN,AppointmentStatus.WAITING,AppointmentStatus.CALLED,
                AppointmentStatus.EMERGENCY_LEAVE).contains(appointment.getStatus()))
            throw invalid("Visit is not eligible for cancellation.");
        appointments.cancelAppointment(visit);
        audit(reviewer.getId(),id,"UPDATE","Cancelled appointment #"+visit);
        if (appointment.getPatient().getUser() != null) {
            long patient=appointment.getPatient().getUser().getId();
            Notification notice=new Notification();
            notice.setNotificationType("HOSPITAL_CANCELLATION");
            notice.setChannel(NotificationChannel.IN_APP);
            notice.setStatus(NotificationStatus.DELIVERED);
            notice.setRecipientAddress("user:"+patient);
            notice.setSubject("Appointment cancelled");
            notice.setMessageBody("Appointment #"+visit+" cancelled. "+request.reason().trim());
            notifications.createNotification(notice,patient,visit);
        }
    }

    private void change(long id,long owner,long actor,Status status,String reason) {
        boolean active=status==Status.APPROVED;
        db.update("""
                update hospitals set application_status=?,status_at=now(),updated_at=now(),revision=revision+1,
                    submitted_at=case when ? then now() else submitted_at end,is_active=?,is_verified=? where id=?
                """,status.name(),status==Status.PENDING_VERIFICATION,active,active || status==Status.SUSPENDED,id);
        db.update("""
                insert into hospital_status_history(hospital_id,revision,actor_id,status,reason)
                    select id,revision,?,application_status,? from hospitals where id=?
                """,actor,reason,id);
        audit(actor,id,"UPDATE",status.name());
        Notification n=new Notification();
        n.setNotificationType("HOSPITAL_APPLICATION");
        n.setChannel(NotificationChannel.IN_APP);
        n.setStatus(NotificationStatus.DELIVERED);
        n.setRecipientAddress("user:"+owner);
        n.setSubject("Hospital application");
        String label=switch(status) {
            case DRAFT -> "Draft";
            case PENDING_VERIFICATION -> "Verification pending";
            case UNDER_REVIEW -> "Under review";
            case CHANGES_REQUESTED -> "Corrections required";
            case APPROVED -> "Hospital active";
            case REJECTED -> "Application rejected";
            case SUSPENDED -> "Hospital suspended";
        };
        n.setMessageBody(label+" · "+reason);
        notifications.createNotification(n,owner,null);
        events.publishEvent(new LiveUpdates.HospitalChange(id,owner,active || status==Status.SUSPENDED));
    }

    private void audit(long actor,Long id,String action,String event) {
        db.update("""
                insert into audit_logs(actor_user_id,target_table,target_record_id,action,details_json)
                values(?,'hospitals',?,?,jsonb_build_object('event',cast(? as text)))
                """,actor,id,action,event);
    }

    public List<Map<String,Object>> list(String email,Status status,String city,String name) {
        audit(actor(email).getId(),null,"VIEW","Application list");
        return db.queryForList("""
                select id,name,city,application_status as status,status_at,submitted_at
                from hospitals where application_status is not null and application_status=coalesce(?,application_status)
                and strpos(lower(city),lower(?))>0 and strpos(lower(name),lower(?))>0 order by status_at desc,id
                """,status==null ? null : status.name(),city.trim(),name.trim());
    }

    public Map<String,Object> mine(String email) {
        long owner=actor(email).getId();
        return owned(owner).map(id->details(id,owner)).orElseGet(Map::of);
    }

    public Map<String,Object> review(String email,long id) {
        audit(actor(email).getId(),id,"VIEW","Application review");
        return details(id,null);
    }

    private Map<String,Object> details(long id,Long owner) {
        var result=db.queryForList("""
                select h.id,h.name,h.hospital_type as "hospitalType",h.registration_number as registration,
                h.established,h.description,h.website,h.representative,h.phone,h.email,h.emergency_available as emergency,
                left(h.opening_hours,5) as opens,right(h.opening_hours,5) as closes,h.state,h.city,h.locality,
                h.pincode as pin,h.address_line as address,h.latitude,h.longitude,h.application_status as status,
                h.submitted_at,h.status_at,h.created_at,h.revision,u.email as "adminEmail",u.phone as mobile,
                u.email_verified_at is not null as verified,u.is_active as "accountActive",
                (select string_agg(department,', ' order by department) from hospital_services where hospital_id=h.id) as departments
                from hospitals h join users u on u.id=h.admin_user_id where h.id=? and h.application_status is not null
                and h.admin_user_id=coalesce(?,h.admin_user_id) for share of h
                """,id,owner).stream().findFirst().orElseThrow(()->new ResourceNotFoundException("Application","id",id));
        result.put("documents",db.queryForList("""
                select kind,media_type,octet_length(content) as size,uploaded_at from hospital_documents
                where hospital_id=? order by kind
                """,id));
        result.put("history",db.queryForList("""
                select status,reason,changed_at,actor_id from hospital_status_history where hospital_id=? order by revision desc
                """,id));
        if (owner!=null) {
            result.put("notices",db.queryForList("""
                    select message_body,created_at from notifications where user_id=? and notification_type='HOSPITAL_APPLICATION'
                    order by id desc limit 10
                    """,owner));
        } else {
            result.put("visits",db.queryForList("""
                    select id,appointment_date,slot_time,status from appointments where hospital_id=?
                    and status in ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED','EMERGENCY_LEAVE') order by appointment_date,slot_time
                    """,id));
        }
        return result;
    }

    public HospitalDocument document(String email,long id,String kind) {
        User viewer=actor(email);
        if (viewer.getRole()!=UserRole.SYSTEM_ADMIN && !owned(viewer.getId()).filter(h->h==id).isPresent())
            throw new AccessDeniedException("Private document");
        var doc=db.query("""
                select media_type,content from hospital_documents where hospital_id=? and kind=?
                """,(rs,i)->new HospitalDocument(rs.getString(1),rs.getBytes(2)),id,kind).stream().findFirst()
                .orElseThrow(()->new ResourceNotFoundException("Document","hospital",id));
        audit(viewer.getId(),id,"EXPORT",kind);
        return doc;
    }
}

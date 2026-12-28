package com.mediqueue.service;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.*;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.PatientRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.mediqueue.dto.DoctorSchedule.ZONE;
import static com.mediqueue.entity.enums.AppointmentStatus.*;

@Service
@Profile("local & !beta")
@Transactional
public class Reception {
    private final JdbcTemplate db;
    private final DoctorCalendar calendar;
    private final AppointmentRepository visits;
    private final PatientRepository patients;
    private final AppointmentService bookings;
    private final HospitalOperationsService operations;
    private final LiveUpdates live;
    private final Prescriptions prescriptions;
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private FollowUpService followUps;
    @org.springframework.beans.factory.annotation.Autowired private QueueBoard queues;

    public Reception(JdbcTemplate db, DoctorCalendar calendar, AppointmentRepository visits,
                     PatientRepository patients, AppointmentService bookings, HospitalOperationsService operations,
                     LiveUpdates live, Prescriptions prescriptions) {
        this.prescriptions=prescriptions;
        this.db=db;
        this.calendar=calendar;
        this.visits=visits;
        this.patients=patients;
        this.bookings=bookings;
        this.operations=operations;
        this.live=live;
    }

    public record Identity(@NotBlank @Size(min=2,max=150) String name, @NotNull @PastOrPresent LocalDate dob,
                           @NotNull Gender gender) {}
    public record Family(@Valid Identity patient, long hospitalId, long doctorId, @NotNull LocalDate date,
                         @NotNull LocalTime slot, @NotNull AppointmentType type, @Size(max=2000) String complaint,
                         Long patientId, @Size(max=40) String healthId, @Size(max=40) String relationship,
                         @Size(max=20) String contact, @Size(max=100) List<@NotNull Long> distinctFrom,
                         Long followUpId) {
        public Family(Identity patient, long hospitalId, long doctorId, LocalDate date,
                      LocalTime slot, AppointmentType type, String complaint,
                      Long patientId, String healthId, String relationship,
                      String contact, List<Long> distinctFrom) {
            this(patient, hospitalId, doctorId, date, slot, type, complaint, patientId, healthId,
                    relationship, contact, distinctFrom, null);
        }
    }
    public record Member(long id,String name,LocalDate dob,String healthId,String relationship,boolean verified) {}
    public record ReviewIdentity(@NotBlank @Size(max=150) String name, @NotNull LocalDate dob,
                                 @NotBlank @Size(max=20) String phone) {}
    public record Lookup(long id,@NotBlank @Size(max=20) String phone) {}
    public record Arrival(@NotNull @Valid Lookup booking, long patientId, @AssertTrue boolean verified,
                          @Size(max=500) String review) {}
    public record Search(@NotBlank @Size(max=40) String healthId,@NotBlank @Size(max=20) String phone) {}
    public record WalkIn(long doctorId, @NotNull LocalTime slot, @NotNull AppointmentType type,
                         @NotBlank @Size(max=20) String phone, @Valid Identity patient,
                         @Size(max=40) String healthId, Long patientId, @AssertTrue boolean verified,
                         @Size(max=100) List<@NotNull Long> distinctFrom,
                         String method, @Size(max=80) String externalRef, Long feePaise) {}
    public record Staff(long user,long hospital,String name) {}
    public record Ticket(long id,String token,String healthId,AppointmentStatus status) {}
    public record Match(long id,String name,LocalDate dob,String healthId) {}
    private static LocalDate today() { return LocalDate.now(ZONE); }
    private static InvalidOperationException invalid(String message) { return new InvalidOperationException(message); }

    public Staff staff(String email) {
        return db.query("""
            select u.id,h.id,h.name from hospital_receptionists r join users u on u.id=r.user_id
            join hospitals h on h.id=r.hospital_id
            where lower(u.email)=lower(?) and u.role='RECEPTIONIST' and u.is_active and h.is_active
            and not r.must_change_password for share of u,r,h
            """,(r,i)->new Staff(r.getLong(1),r.getLong(2),r.getString(3)),email)
            .stream().findFirst().orElseThrow(()->new AccessDeniedException("Reception access unavailable."));
    }

    private static String digits(String value) {
        String number=value.replaceAll("[ +()-]","");
        if(!number.matches("[0-9]{7,15}")) throw invalid("Check the contact number.");
        return number;
    }

    private void audit(long actor,long id,String table,String action,String event) {
        db.update("""
            insert into audit_logs(actor_user_id,target_table,target_record_id,action,details_json)
            values(?,?,?,?,jsonb_build_object('event',cast(? as text)))
            """,actor,table,id,action,event);
    }

    private Patient register(long hospital,Identity details,String phone) {
        if(details.name.strip().length()<2) throw invalid("Enter the patient's full name.");
        var p=new Patient();
        p.setHasAccount(false);
        p.setIdentityVerified(false);
        p.setRegisteredHospitalId(hospital);
        p.setContactPhone(digits(phone));
        p.setFullName(details.name.strip());
        p.setDateOfBirth(details.dob);
        p.setGender(details.gender);
        p.setMadeasiHealthId("MQ-"+UUID.randomUUID().toString().replace("-","").substring(0,20));
        p.setHospitalPatientId(p.getMadeasiHealthId());
        return patients.save(p);
    }

    private List<Member> members(long owner) {
        return db.query("""
            with combined as (
                select p.id, p.full_name, p.date_of_birth, p.madeasi_health_id,
                       fm.relationship, fm.id as link_id
                from family_members fm
                join patients p on p.id = fm.patient_id
                where fm.owner_user_id = ? and fm.consent_status = 'GRANTED'
                union
                select p.id, p.full_name, p.date_of_birth, p.madeasi_health_id,
                       null::varchar as relationship, null::bigint as link_id
                from appointments a
                join patients p on p.id = a.patient_id
                where a.booked_by_user_id = ? and p.user_id is null and not p.has_account
            )
            select c.id, c.full_name, c.date_of_birth, c.madeasi_health_id,
                   coalesce(
                       max(c.relationship),
                       (select (array_agg(a2.family_relationship order by a2.id desc))[1]
                        from appointments a2 where a2.booked_by_user_id=? and a2.patient_id=c.id)
                   ) as relationship,
                   exists(
                       select 1 from appointments a3
                       where a3.patient_id = c.id and a3.checked_in_by_user_id is not null
                   ) as verified
            from combined c
            group by c.id, c.full_name, c.date_of_birth, c.madeasi_health_id
            order by c.full_name, c.id
            """,(r,i)->new Member(r.getLong(1),r.getString(2),r.getObject(3,LocalDate.class),
                r.getString(4),r.getString(5),r.getBoolean(6)),owner,owner,owner);
    }

    public List<Member> familyMembers(String email) {
        long user=db.queryForObject("""
            select id from users where lower(email)=lower(?) and is_active and role='PATIENT'
            and email_verified_at is not null
            """,Long.class,email);
        return members(user);
    }

    // Confirmation must refer to the exact current set, including matches created by a parallel request.
    private void reviewed(long actor,List<Long> candidates,List<Long> excluded) {
        if(candidates.isEmpty() && (excluded==null || excluded.isEmpty())) return;
        if(excluded==null || !new HashSet<>(candidates).equals(new HashSet<>(excluded)))
            throw invalid("Possible duplicate. Review matching records before adding a different person.");
        for(long id:candidates) audit(actor,id,"patients","VIEW","Identity reviewed as a different person");
    }

    // Only appointment access follows the booking account. Chart access follows the actual patient.
    public record Relative(long user,long patient,String relation,boolean existing) {}
    public Relative resolveFamily(String email,Family request) {
        var owner=db.queryForMap("""
            select id,phone from users where lower(email)=lower(?) and role='PATIENT'
            and email_verified_at is not null and is_active for update
            """,email);
        long user=(Long)owner.get("id");
        var profiles=members(user);
        long patient;
        boolean existing=request.patientId!=null;
        String relation=request.relationship==null?null:request.relationship.strip();
        if(existing) {
            if(request.patient!=null || request.contact!=null) throw invalid("Select one existing family member.");
            var member=profiles.stream().filter(m->Objects.equals(m.id,request.patientId)
                && m.healthId.equals(request.healthId)).findFirst()
                .orElseThrow(()->new AccessDeniedException("Family profile unavailable."));
            patient=member.id;
            relation=member.relationship;
            audit(user,patient,"patients","VIEW","Authorized family profile selected");
        } else {
            if(request.patient==null || request.healthId!=null)
                throw invalid("Choose an authorized profile or enter new patient details.");
            var matches=profiles.stream().filter(m->m.dob.equals(request.patient.dob)
                && m.name.strip().equalsIgnoreCase(request.patient.name.strip())).map(Member::id).toList();
            reviewed(user,matches,request.distinctFrom);
            String phone=request.contact==null || request.contact.isBlank()?(String)owner.get("phone"):request.contact;
            patient=register(request.hospitalId,request.patient,phone).getId();
            audit(user,patient,"patients","CREATE","New family profile");
        }
        if(!existing) {
            String linkRel=(relation!=null && FamilyMemberService.SUPPORTED_RELATIONSHIPS.contains(relation))?relation:"Other";
            db.update("""
                insert into family_members(owner_user_id,patient_id,relationship,link_method,consent_status,share_medical_history,responded_at)
                values(?,?,?,'NEW_DEPENDENT','GRANTED',false,clock_timestamp())
                on conflict do nothing
                """,user,patient,linkRel);
        }
        return new Relative(user,patient,relation,existing);
    }

    public long family(String email,Family request) {
        var member=resolveFamily(email,request);
        long user=member.user,patient=member.patient;
        String relation=member.relation;
        boolean existing=member.existing;
        var a=new Appointment();
        a.setBookedByUserId(user);
        a.setVisitType(request.followUpId()!=null?PatientVisitType.FOLLOW_UP:(existing?PatientVisitType.EXISTING_PATIENT:PatientVisitType.NEW_PATIENT));
        a.setFollowUpId(request.followUpId());
        a.setAppointmentDate(request.date);
        a.setSlotTime(request.slot);
        a.setAppointmentType(request.type);
        a.setIsEmergencyPriority(request.type==AppointmentType.EMERGENCY_PRIORITY);
        a.setChiefComplaint(request.complaint);
        var saved=bookings.createAppointment(a,patient,request.doctorId,request.hospitalId);
        if(relation!=null && !relation.isBlank())
            db.update("update appointments set family_relationship=? where id=?",relation,saved.getId());
        live.appointment(saved,null,true);
        audit(user,saved.getId(),"appointments","CREATE","Family appointment booked");
        return saved.getId();
    }

    public Map<String,Object> dashboard(String email) {
        var s=staff(email);
        var day=today();
        var doctors=db.queryForList("""
            select d.id,d.full_name as name,d.department,coalesce(p.queue_paused_on=?,false) paused
            from operational_doctors o join doctors d on d.id=o.id
            left join doctor_profile_details p on p.doctor_id=d.id
            where d.hospital_id=? and d.is_available order by d.full_name
            """,day,s.hospital);
        var rows=db.queryForList("""
            select a.id,d.full_name doctor,a.doctor_id,a.slot_time,a.booking_source,a.visit_type,a.follow_up_id,
                (select r.code||' · '||l.location||' · '||case when bool_or(t.registered_at is not null)
                    then 'Lab visit registered' else 'Tests recommended' end
                    from lab_requests r join hospital_labs l on l.hospital_id=r.hospital_id
                    join lab_tests t on t.request_id=r.id where r.appointment_id=a.id group by r.code,l.location) lab_visit,
                (select f.status from follow_up_recommendations f where f.original_appointment_id=a.id) follow_status,
                a.appointment_date,a.checked_in_at,a.visit_completed_at,a.status,a.queue_token,a.is_late_arrival,
                p.full_name as patient,
                p.user_id is null as accountless, v.version as rx_version, receipt.version_id is not null as handed,
                coalesce(cs.expires_at>now() and cs.revoked_at is null,false) as shared
            from appointments a join doctors d on d.id=a.doctor_id join patients p on p.id=a.patient_id
            left join consultation_sessions cs on cs.appointment_id=a.id
            left join prescription_versions v on v.appointment_id=a.id and v.status='ISSUED'
                and a.status='CONSULTATION_COMPLETED' and p.user_id is null
            left join prescription_handoffs receipt on receipt.version_id=v.id
            where a.hospital_id=? and (a.appointment_date=? or a.status in ('IN_CONSULTATION','CONSULTATION_COMPLETED'))
            order by d.full_name,a.priority_level,a.slot_time,a.created_at,a.id
            """,s.hospital,day);
        var sessions=new HashMap<Long,QueueBoard.Session>();
        var order=new HashMap<Long,Integer>();
        for(var row:rows) {
            if(!day.equals(((java.sql.Date)row.get("appointment_date")).toLocalDate())) continue;
            var views=sessions.computeIfAbsent((Long)row.get("doctor_id"),d->{
                var session=queues.session(d,day);
                int rank=0;
                for(var visit:session.rows()) order.put(visit.id(),rank++);
                return session;
            }).views();
            row.put("queue",views.get(row.get("id")));
            row.put("queue_order",order.get(row.get("id")));
        }
        return Map.of("hospital",s.name,"date",day,"policy",operations.getPolicy(s.hospital),"doctors",doctors,"visits",rows);
    }

    private void listing(Staff s,long doctor) {
        if(db.queryForList("select id from operational_doctors where hospital_id=? and id=?",Long.class,s.hospital,doctor).isEmpty())
            throw invalid("Choose a doctor at this hospital.");
    }

    public Map<String,Object> slots(String email,long doctor) {
        var s=staff(email);
        listing(s,doctor);
        return Map.of("times",bookings.getAvailableSlots(s.hospital,doctor,today()),"types",calendar.read(doctor).types(),
                "feePaise",billingGate.price(s.hospital,doctor,null),"online",gateway.enabled());
    }

    private void available(Staff s,long doctor) {
        listing(s,doctor);
        if(!calendar.lockDoctor(doctor) || calendar.queuePaused(doctor,today()))
            throw invalid("This doctor is unavailable or the queue is paused.");
        calendar.requireListed(doctor);
        var schedule=DoctorCalendar.effective(calendar.read(doctor),calendar.closures(doctor,today()));
        var hours=schedule.hours(today());
        if(hours==null || !hours.end().isAfter(LocalTime.now(ZONE)))
            throw invalid("No remaining clinic hours today.");
    }

    public Map<String,Object> verify(String email,Lookup lookup) {
        return verify(staff(email),lookup);
    }

    private Map<String,Object> verify(Staff s,Lookup lookup) {
        String num=digits(lookup.phone);
        var found=db.queryForList("""
            select a.id,a.patient_id,p.full_name,to_char(p.date_of_birth,'YYYY-MM-DD') as date_of_birth,
                to_char(a.appointment_date,'YYYY-MM-DD') as appointment_date,a.slot_time,d.full_name doctor,
                a.booked_by_user_id is not null as family,a.status,a.checked_in_at,
                p.madeasi_health_id as health_id,a.family_relationship as relationship,
                p.identity_verified,coalesce(bp.full_name,bu.email) as booker_name,
                a.visit_type,a.follow_up_id
            from appointments a join patients p on p.id=a.patient_id join doctors d on d.id=a.doctor_id
            left join users bu on bu.id=a.booked_by_user_id
            left join patients bp on bp.user_id=bu.id
            left join users pu on pu.id=p.user_id
            where a.hospital_id=? and a.id=? and a.booking_source='ONLINE'
            and (regexp_replace(coalesce(bu.phone,''),'[^0-9]','','g')=?
                 or regexp_replace(coalesce(pu.phone,p.contact_phone,''),'[^0-9]','','g')=?)
            """,s.hospital,lookup.id,num,num);
        if(found.size()!=1) throw invalid("No matching online appointment at this hospital.");
        audit(s.user,lookup.id,"appointments","VIEW","Online booking checked");
        return found.getFirst();
    }

    public List<Map<String,Object>> searchOnlineArrivals(String email,String query) {
        var s=staff(email);
        String q=query==null?"":query.trim();
        if(q.isEmpty()) throw invalid("Enter an Appointment ID, Health ID, mobile number, or patient name.");
        String digitTerm=q.replaceAll("[ +()-]","");
        Long exactId=digitTerm.matches("[0-9]{1,12}")?Long.parseLong(digitTerm):null;
        String likeName="%"+q.toLowerCase(Locale.ROOT)+"%";
        var rows=db.queryForList("""
            select a.id,a.patient_id,p.full_name,to_char(p.date_of_birth,'YYYY-MM-DD') as date_of_birth,
                to_char(a.appointment_date,'YYYY-MM-DD') as appointment_date,a.slot_time,d.full_name doctor,
                a.booked_by_user_id is not null as family,a.status,a.checked_in_at,
                p.madeasi_health_id as health_id,a.family_relationship as relationship,
                p.identity_verified,coalesce(bp.full_name,bu.email) as booker_name,
                a.visit_type,a.follow_up_id,
                coalesce(pu.phone,p.contact_phone,bu.phone) as lookup_phone
            from appointments a join patients p on p.id=a.patient_id join doctors d on d.id=a.doctor_id
            left join users bu on bu.id=a.booked_by_user_id
            left join patients bp on bp.user_id=bu.id
            left join users pu on pu.id=p.user_id
            where a.hospital_id=? and a.appointment_date=? and a.booking_source='ONLINE'
              and a.checked_in_at is null and a.status in ('CONFIRMED','BOOKED','WAITING')
              and (
                (?::bigint is not null and a.id=?)
                or upper(btrim(p.madeasi_health_id))=upper(?)
                or (?<>'' and (regexp_replace(coalesce(pu.phone,p.contact_phone,''),'[^0-9]','','g')=?
                               or regexp_replace(coalesce(bu.phone,''),'[^0-9]','','g')=?))
                or lower(p.full_name) like ? or to_char(a.slot_time,'HH24:MI')=?
              )
            order by a.slot_time asc nulls last, a.id asc
            limit 10
            """,s.hospital,today(),exactId,exactId,q,digitTerm.matches("[0-9]{7,15}")?digitTerm:"",digitTerm,digitTerm,likeName,q);
        if(!rows.isEmpty()) audit(s.user,((Number)rows.getFirst().get("id")).longValue(),"appointments","VIEW","Online arrival search");
        return rows;
    }

    public List<Match> candidates(String email,ReviewIdentity identity) {
        return candidates(staff(email),identity);
    }

    // Only records already known to this hospital can be surfaced by demographics.
    // Other verified online records require the exact Health ID + contact lookup.
    private List<Match> candidates(Staff s,ReviewIdentity identity) {
        var results=db.query("""
            select p.id,p.full_name,p.date_of_birth,p.madeasi_health_id
            from patients p left join users u on u.id=p.user_id
            where lower(btrim(p.full_name))=lower(btrim(?)) and p.date_of_birth=?
            and regexp_replace(coalesce(u.phone,p.contact_phone),'[^0-9]','','g')=?
            and (p.user_id is null or (u.role='PATIENT' and u.email_verified_at is not null and u.is_active))
            and exists(select from appointments a where a.patient_id=p.id and a.hospital_id=?
                and a.checked_in_by_user_id is not null) order by p.id
            """,(r,i)->new Match(r.getLong(1),r.getString(2),r.getObject(3,LocalDate.class),r.getString(4)),
            identity.name.strip(),identity.dob,digits(identity.phone),s.hospital);
        for(var match:results) audit(s.user,match.id,"patients","VIEW","Potential duplicate reviewed at this hospital");
        return results;
    }

    public Match identify(String email,Search search) {
        return identify(staff(email),search);
    }

    private Match identify(Staff s,Search search) {
        var matches=db.query("""
            select p.id,p.full_name,p.date_of_birth,p.madeasi_health_id
            from patients p left join users u on u.id=p.user_id
            where p.madeasi_health_id=? and regexp_replace(coalesce(u.phone,p.contact_phone),'[^0-9]','','g')=?
            and ((u.role='PATIENT' and u.email_verified_at is not null and u.is_active)
                or (p.user_id is null and not p.has_account and exists
                    (select from appointments a where a.patient_id=p.id and a.hospital_id=? and a.checked_in_by_user_id is not null)))
            """,(r,i)->new Match(r.getLong(1),r.getString(2),r.getObject(3,LocalDate.class),r.getString(4)),
            search.healthId.strip(),digits(search.phone),s.hospital);
        if(matches.size()!=1) throw invalid("No verified match. Check the Health ID and contact number.");
        var match=matches.getFirst();
        audit(s.user,match.id,"patients","VIEW","Health ID and contact matched");
        return match;
    }

    private Appointment locked(Staff s,long id) {
        if(db.queryForList("select id from appointments where id=? and hospital_id=?",Long.class,id,s.hospital).isEmpty())
            throw invalid("Visit unavailable.");
        calendar.lockVisit(id);
        return visits.findByIdAndHospitalId(id,s.hospital).orElseThrow(()->invalid("Visit unavailable."));
    }

    private Ticket save(Staff s,Appointment a,AppointmentStatus status) {
        db.queryForObject("select set_config('madeasi.actor',?,true)",String.class,String.valueOf(s.user));
        a.setStatus(status);
        visits.saveAndFlush(a);
        audit(s.user,a.getId(),"appointments","UPDATE",status.name()+(a.getIsLateArrival()?" · late arrival":""));
        live.appointment(a,null,status==NO_SHOW);
        return new Ticket(a.getId(),a.getQueueToken(),a.getPatient().getMadeasiHealthId(),status);
    }

    private static boolean pending(Appointment a) {
        return a.getCheckedInAt()==null && Set.of(CONFIRMED,BOOKED,WAITING).contains(a.getStatus());
    }

    public Ticket arrive(String email,Arrival request) {
        var s=staff(email);
        var a=locked(s,request.booking.id);
        verify(s,request.booking);
        if(!request.verified || !a.getPatient().getId().equals(request.patientId) || !pending(a)
                || !a.getAppointmentDate().equals(today())) throw invalid("Verify today's pending appointment and patient.");
        long doctor=a.getDoctor().getId();
        available(s,doctor);
        var policy=operations.getPolicy(s.hospital);
        var grace=policy.lateArrivalGraceMins();
        var due=a.getSlotTime()==null?null:today().atTime(a.getSlotTime());
        var now=LocalDateTime.now(ZONE);
        boolean late=due!=null && now.isAfter(due.plusMinutes(grace==null?0:grace));
        if(late && grace!=null && !policy.allowLateCheckIn()) throw invalid("Hospital policy requires rescheduling.");
        if(late || due==null) {
            if(request.review==null || request.review.isBlank()) throw invalid("Record your review and confirm doctor availability.");
            a.setLateAdjustmentNote(request.review.strip());
            a.setIsLateArrival(late);
        }
        calendar.issueToken(a,s.hospital,doctor,today());
        if(late && policy.queue().reinsertion()==QueueSettings.Reinsertion.AFTER_WAITING)
            db.update("update appointments set reinsert_after=clock_timestamp() where id=?",a.getId());
        a.setCheckedInByUserId(s.user);
        a.setCheckedInAt(OffsetDateTime.now());
        db.update("update patients set identity_verified=true,updated_at=clock_timestamp() where id=? and not identity_verified",
                a.getPatient().getId());
        return save(s,a,WAITING);
    }

    @org.springframework.beans.factory.annotation.Autowired private BillingGate billingGate;
    @org.springframework.beans.factory.annotation.Autowired private RazorpayGateway gateway;
    @org.springframework.beans.factory.annotation.Autowired private BillingLedger ledger;

    public long prepareWalkIn(String email,WalkIn request) {
        var s=staff(email);
        available(s,request.doctorId);
        if(operations.getPolicy(s.hospital).queue().walkIns()==QueueSettings.WalkIns.CLOSED)
            throw invalid("Walk-ins are closed by hospital policy.");
        db.queryForObject("select set_config('madeasi.actor',?,true)",String.class,String.valueOf(s.user));
        if(!request.verified) throw invalid("Verify the patient's identity first.");
        boolean existing=request.healthId!=null && !request.healthId.isBlank();
        long patient;
        if(existing) {
            var match=identify(s,new Search(request.healthId,request.phone));
            if(!Objects.equals(match.id,request.patientId) || request.patient!=null) throw invalid("Verify this patient again.");
            patient=match.id;
        } else {
            if(request.patient==null || request.patientId!=null) throw invalid("Enter the new patient's details.");
            // Serialize new registrations even when two desks picked different doctors.
            db.queryForList("select pg_advisory_xact_lock(hashtextextended(?,?))",digits(request.phone),s.hospital);
            var check=new ReviewIdentity(request.patient.name,request.patient.dob,request.phone);
            reviewed(s.user,candidates(s,check).stream().map(Match::id).toList(),request.distinctFrom);
            patient=register(s.hospital,request.patient,request.phone).getId();
            audit(s.user,patient,"patients","CREATE","Registered walk-in");
        }
        return patient;
    }

    public Ticket walkIn(String email,WalkIn request) {
        long patient=prepareWalkIn(email,request);
        var s=staff(email);
        long fee=billingGate.price(s.hospital,request.doctorId,null);
        if(fee>0 && (!Objects.equals(request.feePaise,fee) || !Set.of("CASH","EXTERNAL").contains(Objects.toString(request.method,""))))
            throw invalid("Review the consultation fee and record payment first.");
        var ticket=admitPaid(s,patient,request.doctorId,request.slot,request.type,request.patient==null);
        if(fee>0) ledger.manual(s,patient,request,ticket,fee);
        return ticket;
    }

    public Ticket admitPaid(Staff s,long patient,long doctor,LocalTime slot,AppointmentType type,boolean existing) {
        available(s,doctor);
        if(operations.getPolicy(s.hospital).queue().walkIns()==QueueSettings.WalkIns.CLOSED)
            throw invalid("Walk-ins are closed by hospital policy.");
        db.queryForObject("select set_config('madeasi.actor',?,true)",String.class,String.valueOf(s.user));
        var a=new Appointment();
        a.setBookingSource(BookingSource.WALK_IN);
        a.setVisitType(existing?PatientVisitType.EXISTING_PATIENT:PatientVisitType.NEW_PATIENT);
        a.setAppointmentDate(today());
        a.setSlotTime(slot);
        a.setAppointmentType(type);
        a.setCheckedInAt(OffsetDateTime.now());
        a.setCheckedInByUserId(s.user);
        db.update("update patients set identity_verified=true,updated_at=clock_timestamp() where id=? and not identity_verified",
                patient);
        return save(s,bookings.createAppointment(a,patient,doctor,s.hospital),WAITING);
    }

    public Ticket next(String email,long doctor) {
        var s=staff(email);
        available(s,doctor);
        if(!db.queryForList("""
            select a.id from appointments a join doctors d on d.id=a.doctor_id
            where d.user_id=(select user_id from doctors where id=?)
            and a.status in ('CALLED','IN_CONSULTATION','CONSULTATION_COMPLETED')
            """,Long.class,doctor).isEmpty()) throw invalid("Finish the current visit before calling another patient.");
        long id=queues.session(doctor,today()).views().values().stream().filter(QueueBoard.View::eligible)
                .map(QueueBoard.View::appointment).findFirst()
                .orElseThrow(()->invalid("No eligible patients during current clinic hours."));
        var a=visits.findById(id).orElseThrow();
        a.setCalledAt(OffsetDateTime.now());
        return save(s,a,CALLED);
    }

    public boolean setQueuePaused(String email,long doctor,boolean paused) {
        var s=staff(email);
        listing(s,doctor);
        calendar.lockDoctor(doctor);
        if (paused) {
            db.update("""
                insert into doctor_profile_details(doctor_id,queue_paused_on) values(?,?)
                on conflict (doctor_id) do update set queue_paused_on=excluded.queue_paused_on
                """,doctor,today());
        } else {
            db.update("update doctor_profile_details set queue_paused_on=null where doctor_id=? and queue_paused_on=?",
                    doctor,today());
        }
        audit(s.user,doctor,"doctors","UPDATE",paused?"Reception paused queue":"Reception resumed queue");
        live.doctor(doctor,today(),false);
        return paused;
    }

    public record VerifyPatient(@NotBlank @Size(max=32) String healthId, @AssertTrue boolean verified) {}
    public enum Output { PRINT, DOWNLOAD }

    private Appointment offlineVisit(Staff s,long id,VerifyPatient check) {
        var a=locked(s,id);
        var person=a.getPatient();
        if(!check.verified || person.getUser()!=null || !Boolean.FALSE.equals(person.getHasAccount())
                || a.getCheckedInByUserId()==null || !person.getMadeasiHealthId().equals(check.healthId.strip()))
            throw new AccessDeniedException("Check the patient and visit.");
        return a;
    }

    // The receptionist records the attending patient's explicit decision. The booking user
    // never becomes the consent principal. Only this hospital's finalized summaries are shared.
    public void localConsent(String email,long id,VerifyPatient check,boolean grant) {
        var s=staff(email);
        var a=offlineVisit(s,id,check);
        if(a.getStatus()!=IN_CONSULTATION) throw invalid("No active consultation.");
        int changed=grant?db.update("""
            update consultation_sessions set granted_at=now(),expires_at=now()+interval '1 hour',revoked_at=null
            where appointment_id=? and record_id is null
            and (expires_at is null or expires_at<=now() or revoked_at is not null)
            """,id):db.update("""
            update consultation_sessions set revoked_at=now() where appointment_id=? and record_id is null
            and revoked_at is null and granted_at is not null
            """,id);
        if(changed!=1) throw invalid("Access has changed. Refresh this visit.");
        audit(s.user,id,"appointments",grant?"CONSENT_GRANTED":"CONSENT_REVOKED","In-person decision for this hospital");
        live.appointment(a,null,false);
    }

    private Prescriptions.Version handoffVersion(Staff s,Appointment a,int version) {
        var rx=prescriptions.forHandoff(s.hospital,a.getId(),version);
        if(!rx.document().visit().healthId().equals(a.getPatient().getMadeasiHealthId()))
            throw new AccessDeniedException("Prescription identity mismatch.");
        return rx;
    }

    public byte[] export(String email,long id,int version,VerifyPatient check,Output output) {
        var s=staff(email);
        var a=offlineVisit(s,id,check);
        var rx=handoffVersion(s,a,version);
        var pdf=PrescriptionPdf.render(rx);
        audit(s.user,rx.id(),"prescription_versions","EXPORT","Reception "+output.name()+" requested for visit "+id);
        return pdf;
    }

    public void handoff(String email,long id,int version,VerifyPatient check) {
        var s=staff(email);
        var a=offlineVisit(s,id,check);
        var rx=handoffVersion(s,a,version);
        if(db.update("""
            insert into prescription_handoffs(version_id,handed_by)
            select ?,? where exists(select from audit_logs where target_table='prescription_versions'
                and target_record_id=? and actor_user_id=? and action='EXPORT')
            on conflict do nothing
            """,rx.id(),s.user,rx.id(),s.user)!=1) throw invalid("Open the current prescription before confirming handoff.");
        audit(s.user,rx.id(),"prescription_versions","UPDATE","Prescription handed to patient for visit "+id);
        live.appointment(a,null,false);
    }

    public Ticket depart(String email,long id) {
        var s=staff(email);
        var a=locked(s,id);
        if(a.getStatus()!=CONSULTATION_COMPLETED) throw invalid("The doctor must complete the consultation first.");
        a.setVisitCompletedAt(OffsetDateTime.now());
        a.setCompletedAt(a.getVisitCompletedAt());
        a.setVisitCompletedByUserId(s.user);
        return save(s,a,VISIT_COMPLETED);
    }

    public void skip(String email,long id,String reason,boolean skip) {
        var s=staff(email);
        var a=locked(s,id);
        if(!pending(a) || !a.getAppointmentDate().equals(today()) || a.getQueueToken()==null)
            throw invalid("Only today's unverified appointments can be skipped or restored.");
        var p=operations.getPolicy(s.hospital).queue();
        if(skip && Boolean.FALSE.equals(p.allowSkip())) throw invalid("Temporary skips are disabled.");
        if(skip && p.checkInGrace()!=null && a.getSlotTime()!=null &&
                LocalDateTime.now(ZONE).isBefore(today().atTime(a.getSlotTime()).plusMinutes(p.checkInGrace())))
            throw invalid("Wait for the check-in grace period to end.");
        if(reason==null || reason.isBlank() || reason.length()>500) throw invalid("Record a review reason.");
        db.queryForList("select set_config('madeasi.actor',?,true),set_config('madeasi.review',?,true)",
                String.valueOf(s.user),reason.strip());
        if(db.update("""
            update appointments set skipped_at=case when ? then clock_timestamp() else null end
            where id=? and (skipped_at is null)=?
            """,skip,id,skip)!=1) throw invalid("Queue status changed. Refresh and review.");
        audit(s.user,id,"appointments","UPDATE",skip?"Temporarily skipped":"Restored for arrival verification");
        live.appointment(a,null,false);
    }

    public Ticket absent(String email,long id,String reason) {
        var s=staff(email);
        var a=locked(s,id);
        if(!pending(a) && a.getStatus()!=CALLED) throw invalid("Only absent or unanswered visits can be marked no-show.");
        var policy=operations.getPolicy(s.hospital);
        var cutoff=policy.noShowCutoffMins();
        var due=a.getAppointmentDate().atTime(a.getSlotTime()==null?LocalTime.MIN:a.getSlotTime());
        if(LocalDateTime.now(ZONE).isBefore(due.plusMinutes(cutoff==null?0:cutoff)))
            throw invalid("The scheduled time or configured cutoff has not been reached.");
        if(reason==null || reason.isBlank() || reason.length()>500) throw invalid("Record the manual no-show review.");
        a.setLateAdjustmentNote(reason.strip());
        a.setHoldNoShowSlot(!policy.releaseNoShowSlot());
        Ticket saved = save(s,a,NO_SHOW);
        if(followUps!=null) followUps.releaseOnAppointmentCancel(a.getId());
        return saved;
    }
}

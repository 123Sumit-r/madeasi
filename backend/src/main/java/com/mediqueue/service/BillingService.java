package com.mediqueue.service;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.enums.*;
import com.mediqueue.exception.*;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.service.BillingAccess.Actor;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import static com.mediqueue.dto.DoctorSchedule.ZONE;
import static com.mediqueue.service.RazorpayGateway.*;

@Service
@Profile("local & !beta")
public class BillingService {
    final JdbcTemplate db;
    final TransactionTemplate tx;
    final BillingAccess access;
    final RazorpayGateway gateway;
    final BillingLedger ledger;
    private final Reception reception;
    private final AppointmentService bookings;
    private final AppointmentRepository appointments;
    private final DoctorCalendar calendar;
    private final FollowUpService followUps;
    private final BillingGate gate;

    BillingService(JdbcTemplate db,PlatformTransactionManager manager,BillingAccess access,RazorpayGateway gateway,
        BillingLedger ledger,Reception reception,AppointmentService bookings,AppointmentRepository appointments,
        DoctorCalendar calendar,FollowUpService followUps,BillingGate gate) {
        this.db=db; tx=new TransactionTemplate(manager); this.access=access; this.gateway=gateway;
        this.ledger=ledger; this.reception=reception; this.bookings=bookings; this.appointments=appointments;
        this.calendar=calendar; this.followUps=followUps; this.gate=gate;
    }
    static InvalidOperationException invalid(String message) { return new InvalidOperationException(message); }
    public record Intent(@NotNull @Valid Reception.Family visit, boolean family,long feePaise) {}
    public record Proof(@NotBlank String razorpay_order_id,@NotBlank String razorpay_payment_id,
        @NotBlank @Size(max=64) String razorpay_signature) {}
    record Order(UUID ref,long site,long doctor,long payer,long patient,LocalDate date,LocalTime slot,
        AppointmentType type,Long follow,boolean walk,boolean family,boolean fresh,String relationship,long fee,
        String state,String gatewayOrder,String payment,boolean reserved,String review) {}
    Order get(UUID ref,boolean lock) {
        return db.queryForObject("""
            select *,holding and expires_at>clock_timestamp() reserved from billing_orders where ref=?
            """+(lock?" for update":""),(r,i)->new Order(ref,r.getLong("hospital_id"),r.getLong("doctor_id"),
                r.getLong("payer_id"),r.getLong("patient_id"),r.getObject("visit_date",LocalDate.class),
                r.getObject("slot",LocalTime.class),AppointmentType.valueOf(r.getString("visit_type")),
                (Long)r.getObject("follow_up_id"),r.getBoolean("walk_in"),r.getBoolean("family"),
                r.getBoolean("new_patient"),r.getString("relationship"),r.getLong("fee_paise"),
                r.getString("state"),r.getString("gateway_order"),r.getString("gateway_payment"),
                r.getBoolean("reserved"),r.getString("review")),ref);
    }
    Map<String,Object> quote(Actor a,long site,long doctor,Long follow) {
        a.require(a.patient());
        if(follow!=null) followUps.prepareBooking(a.email(),follow);
        return Map.of("feePaise",gate.price(site,doctor,follow),"enabled",gateway.enabled(),"minutes",gateway.minutes);
    }
    private long self(Actor actor,Long selected) {
        long patient=db.queryForObject("select id from patients where user_id=? for share",Long.class,actor.id());
        actor.require(selected==null || selected==patient);
        return patient;
    }
    @Scheduled(fixedDelay=30000)
    void expire() { gate.expire(); }

    // Recover a crash between the durable capture and the appointment transaction.
    @Scheduled(fixedDelay=60000,initialDelay=30000)
    void recover() {
        if(!gateway.enabled()) return;
        for(UUID ref:db.queryForList("""
            select ref from billing_orders where state='CAPTURED' and not walk_in
              and captured_at<now()-interval '30 seconds' order by captured_at limit 10
            """,UUID.class)) {
            try { refresh(ref); }
            catch(RuntimeException ex) { ledger.audit(ref,get(ref,false).payer,"STATUS CHECK UNAVAILABLE"); }
        }
    }

    Map<String,Object> reserve(Actor a,Intent intent,Reception.WalkIn walk) {
        gateway.checkoutKey();
        boolean desk=walk!=null;
        a.require(desk?a.desk():a.patient());
        var v=desk?new Reception.Family(walk.patient(),a.site(),walk.doctorId(),LocalDate.now(ZONE),walk.slot(),
            walk.type(),null,walk.patientId(),walk.healthId(),null,null,walk.distinctFrom()):intent.visit();
        Long fee=desk?walk.feePaise():Long.valueOf(intent.feePaise());
        boolean family=!desk && intent.family();
        expire();
        // Never replace an unknown order after an API timeout. Re-fetch expired orders before another attempt.
        for(var ref:db.queryForList("""
            select ref from billing_orders where payer_id=? and doctor_id=? and visit_date=? and slot=?
            and state not in ('SUCCESS','REVIEW') and gateway_order is not null order by created_at desc
            """,UUID.class,a.id(),v.doctorId(),v.date(),v.slot())) refresh(ref);
        UUID next=UUID.randomUUID();
        UUID ref=tx.execute(t->{
            Appointment probe=new Appointment();
            probe.setAppointmentType(v.type());
            calendar.checkBooking(v.doctorId(),v.hospitalId(),probe,v.date(),v.slot());
            if(!db.queryForObject("select is_available from doctors where id=?",Boolean.class,v.doctorId())
                || v.slot().getNano()!=0 || v.slot().getSecond()!=0)
                throw invalid("Choose an available time.");
            long price=gate.price(v.hospitalId(),v.doctorId(),v.followUpId());
            if(price<=0 || !Objects.equals(fee,price)) throw invalid("Review the updated fee before paying.");
            var relative=family?reception.resolveFamily(a.email(),v):null;
            long patient=desk?reception.prepareWalkIn(a.email(),walk):family?relative.patient():self(a,v.patientId());
            gate.lock(patient,v.date(),v.slot());
            if(appointments.existsActivePatientSlot(patient,v.date(),v.slot()) ||
                appointments.existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNot(
                    v.hospitalId(),v.doctorId(),v.date(),v.slot(),AppointmentStatus.CANCELLED))
                throw new DuplicateResourceException("This appointment time has already been booked.");
            if(v.followUpId()!=null) followUps.validateBooking(v.followUpId(),v.hospitalId(),patient,a.id());
            var existing=db.queryForList("""
                select ref from billing_orders where patient_id=? and visit_date=? and slot=? and
                (holding or state in ('REVIEW','CAPTURED','PROCESSING','AUTHORIZED') or
                  (state='EXPIRED' and (last_check is null or last_check<expires_at or
                    exists(select from billing_attempts where ref=billing_orders.ref and status='authorized'))))
                and not exists(select from billing_refunds f where f.ref=billing_orders.ref and f.state='PROCESSED'
                    group by f.ref having sum(f.amount)>=billing_orders.fee_paise)
                for update
                """,UUID.class,patient,v.date(),v.slot());
            if(!existing.isEmpty()) {
                Order prev=get(existing.getFirst(),false);
                if(prev.payer==a.id() && prev.reserved && prev.doctor==v.doctorId() && prev.fee==price
                    && prev.type==v.type() && Objects.equals(prev.follow,v.followUpId())) return prev.ref;
                throw invalid("Check the existing payment before booking this time again.");
            }
            gate.available(patient,v.doctorId(),v.date(),v.slot());
            if(db.queryForObject("select count(*) from billing_orders where payer_id=? and holding",Integer.class,a.id())
                >=(desk?10:3)) throw invalid("Finish a pending payment before reserving another time.");
            db.update("""
                insert into billing_orders(ref,hospital_id,doctor_id,payer_id,patient_id,visit_date,slot,visit_type,
                  follow_up_id,walk_in,family,new_patient,relationship,fee_paise,method,expires_at,state)
                values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'RAZORPAY',
                  least(clock_timestamp()+?*interval '1 minute',(?::date+?::time) at time zone 'Asia/Kolkata'),'PROCESSING')
                """,next,v.hospitalId(),v.doctorId(),a.id(),patient,v.date(),v.slot(),v.type().name(),v.followUpId(),
                desk,family,v.patient()!=null,family?relative.relation():null,price,gateway.minutes,v.date(),v.slot());
            db.update("insert into billing_drafts values(?,?)",next,v.complaint());
            return next;
        });
        if(next.equals(ref)) {
            try {
                var created=gateway.order(ref,get(ref,false).fee);
                if(amount(created,"amount")!=fee || !"INR".equals(created.path("currency").asString(""))
                    || !ref.toString().equals(created.path("receipt").asString("")))
                    throw invalid("Order mismatch.");
                db.update("""
                    update billing_orders set gateway_order=?,state=case when holding then 'PENDING' else 'EXPIRED' end
                    where ref=? and gateway_order is null and state='PROCESSING'
                    """,id(created.path("id").asString(""),"order"),ref);
            } catch(RuntimeException ex) { review(ref,"Order creation uncertain"); }
        }
        return result(a,ref,true);
    }

    Map<String,Object> result(Actor actor,UUID ref,boolean checkout) {
        var data=new LinkedHashMap<>(access.require(actor,ref));
        data.put("now",Instant.now());
        if(checkout && gateway.enabled() && (actor.patient() || actor.desk()) && Boolean.TRUE.equals(data.get("reserved"))
            && Set.of("PENDING","FAILED").contains(data.get("state"))) {
            data.put("orderId",get(ref,false).gatewayOrder);
            data.put("key",gateway.checkoutKey());
        }
        return data;
    }
    void verify(Actor a,UUID ref,Proof proof) {
        a.require(a.patient() || a.desk());
        access.require(a,ref);
        Order o=get(ref,false);
        String pay=id(proof.razorpay_payment_id(),"pay");
        if(o.gatewayOrder==null || !o.gatewayOrder.equals(proof.razorpay_order_id())
            || !gateway.signed(o.gatewayOrder,pay,proof.razorpay_signature()))
            throw invalid("We could not verify the payment signature.");
        fetch(ref,pay);
    }
    void refresh(UUID ref) {
        Order order=get(ref,false);
        if(order.gatewayOrder==null) return;
        if(order.payment!=null) { fetch(ref,order.payment); return; }
        var list=gateway.payments(order.gatewayOrder).path("items");
        if(!list.isArray()) throw invalid("Unable to check payment status.");
        for(var p:list) fetch(ref,id(p.path("id").asString(""),"pay"));
        db.update("update billing_orders set last_check=clock_timestamp() where ref=?",ref);
    }
    void review(UUID ref,String reason) {
        db.update("""
            update billing_orders set holding=false,state=case when state='SUCCESS' then state else 'REVIEW' end,
            review=? where ref=?
            """,reason,ref);
    }

    void fetch(UUID ref,String pay) {
        var p=gateway.payment(pay);
        String status=p.path("status").asString("");
        if(!pay.equals(p.path("id").asString("")) || !Objects.equals(get(ref,false).gatewayOrder,p.path("order_id").asString("")))
            throw invalid("This payment does not match the order.");
        boolean confirm=tx.execute(t->{
            var o=get(ref,true);
            long paid=amount(p,"amount");
            if(paid!=o.fee || !"INR".equals(p.path("currency").asString(""))) {
                review(ref,"Amount or currency mismatch");
                return false;
            }
            db.update("""
                insert into billing_attempts(gateway_payment,ref,status,amount) values(?,?,?,?)
                on conflict(gateway_payment) do update set status=excluded.status,observed_at=clock_timestamp()
                where billing_attempts.ref=excluded.ref and billing_attempts.status not in ('captured','refunded')
                """,pay,ref,status,paid);
            if(!"captured".equals(status) || !p.path("captured").isBoolean() || !p.path("captured").asBoolean()) {
                if("refunded".equals(status) && (o.payment==null || !db.queryForObject(
                    "select exists(select from billing_refunds where ref=? and state<>'FAILED')",Boolean.class,ref)))
                    review(ref,"External refund");
                if(o.reserved && o.payment==null && Set.of("authorized","failed").contains(status)) {
                    db.update("""
                        update billing_orders set state=case when exists(select from billing_attempts
                        where ref=? and status='authorized') then 'AUTHORIZED' else 'FAILED' end where ref=?
                        """,ref,ref);
                }
                return false;
            }
            if(o.payment!=null) {
                if(!o.payment.equals(pay)) review(ref,"Duplicate capture");
                else if(amount(p,"amount_refunded")>db.queryForObject(
                    "select coalesce(sum(amount),0) from billing_refunds where ref=? and state<>'FAILED'",Long.class,ref))
                    review(ref,"External refund");
                else if("CAPTURED".equals(o.state) && !o.walk) return true;
                return false;
            }
            db.update("update billing_orders set gateway_payment=?,captured_at=clock_timestamp(),state='CAPTURED' where ref=?",pay,ref);
            if(amount(p,"amount_refunded")!=0 || o.review!=null || (o.walk && !o.reserved)) {
                review(ref,o.review!=null?o.review:o.walk?"Arrival not completed":"External refund");
                return false;
            }
            return !o.walk;
        });
        if(confirm) confirm(ref,null);
    }

    void confirm(UUID ref,Actor desk) {
        try {
            tx.executeWithoutResult(t->{
                var o=get(ref,true);
                if("SUCCESS".equals(o.state)) return;
                if(!"CAPTURED".equals(o.state) || o.walk!=(desk!=null) || o.review!=null)
                    throw invalid("Check payment before confirming.");
                if(o.walk && (!o.reserved || !o.date.equals(LocalDate.now(ZONE))))
                    throw invalid("Review the expired reservation.");
                db.update("update billing_orders set state='CONFIRMING',holding=false where ref=?",ref);
                var visit=new Appointment();
                visit.setAppointmentType(o.type);
                calendar.checkBooking(o.doctor,o.site,visit,o.date,o.slot);
                if(gate.price(o.site,o.doctor,o.follow)!=o.fee) throw invalid("Review the changed fee.");
                long appointment;
                if(o.walk) {
                    var s=reception.staff(desk.email());
                    desk.require(s.user()==o.payer && s.hospital()==o.site);
                    ledger.audit(ref,s.user(),"ARRIVAL VERIFIED");
                    appointment=reception.admitPaid(s,o.patient,o.doctor,o.slot,o.type,!o.fresh).id();
                } else {
                    String email=db.queryForObject("""
                        select email from users where id=? and is_active and email_verified_at is not null and role='PATIENT' for share
                        """,String.class,o.payer);
                    if(o.family) {
                        db.queryForList("select id from family_members where owner_user_id=? and patient_id=? for share",o.payer,o.patient);
                        if(reception.familyMembers(email).stream().noneMatch(m->m.id()==o.patient))
                            throw BillingAccess.denied();
                        visit.setBookedByUserId(o.payer);
                        if(o.relationship!=null && !o.relationship.isBlank()) visit.setFamilyRelationship(o.relationship);
                    } else self(new Actor(o.payer,"PATIENT",email,null),o.patient);
                    visit.setBookingSource(BookingSource.ONLINE);
                    visit.setVisitType(o.fresh?PatientVisitType.NEW_PATIENT:PatientVisitType.EXISTING_PATIENT);
                    visit.setAppointmentDate(o.date);
                    visit.setSlotTime(o.slot);
                    visit.setFollowUpId(o.follow);
                    visit.setChiefComplaint(db.queryForObject("select complaint from billing_drafts where ref=?",String.class,ref));
                    appointment=bookings.createAppointment(visit,o.patient,o.doctor,o.site).getId();
                }
                ledger.complete(ref,appointment);
            });
        } catch(RuntimeException failure) {
            org.slf4j.LoggerFactory.getLogger(BillingService.class).warn("Confirmation requires review ({})",
                failure.getClass().getSimpleName());
            db.update("""
                update billing_orders set state='REVIEW',holding=false,review='Confirmation unavailable'
                where ref=? and state='CAPTURED'
                """,ref);
        }
    }
}

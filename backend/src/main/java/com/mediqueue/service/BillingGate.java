package com.mediqueue.service;

import com.mediqueue.entity.Appointment;
import com.mediqueue.exception.*;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
@Profile("local & !beta")
public class BillingGate implements BookingGate {
    private final JdbcTemplate db;
    BillingGate(JdbcTemplate db) { this.db=db; }

    public long price(long hospital,long doctor,Long followUp) {
        var prices=db.query("""
            select d.consultation_fee from doctors d where d.id=? and d.hospital_id=?
            """,(r,i)->r.getBigDecimal(1),doctor,hospital);
        if(prices.isEmpty() || prices.getFirst()==null || prices.getFirst().signum()<0)
            throw new InvalidOperationException("Consultation fee unavailable. Contact the hospital.");
        // The recommendation is authorized before reservation and linked (or rolled back) at booking.
        if(followUp!=null && Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from billing_free_followups f join follow_up_recommendations r
              on r.hospital_id=f.hospital_id where f.enabled and f.hospital_id=? and r.doctor_id=?
              and r.id=? and r.status in ('RECOMMENDED','OVERDUE'))
            """,Boolean.class,hospital,doctor,followUp))) return 0;
        return prices.getFirst().movePointRight(2).longValueExact();
    }

    // All booking paths take the existing doctor lock first, then serialize a patient's slot across doctors.
    public void lock(long patient,LocalDate date,LocalTime slot) {
        db.queryForList("select pg_advisory_xact_lock(hashtextextended(?,29))",patient+"/"+date+"/"+slot);
    }

    public void expire() {
        db.update("""
            update billing_orders set holding=false,
                state=case when state='PROCESSING' then 'REVIEW' when captured_at is null then 'EXPIRED'
                    when not walk_in then 'CAPTURED' else 'REVIEW' end,
                review=case when state='PROCESSING' then 'Order creation uncertain'
                    when captured_at is not null and walk_in then 'Arrival not completed' else review end
            where holding and expires_at<=clock_timestamp()
            """);
    }

    @Override public void available(long patient,long doctor,LocalDate date,LocalTime slot) {
        lock(patient,date,slot);
        if(Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from billing_orders where holding and expires_at>clock_timestamp()
                and visit_date=? and slot=? and (doctor_id=? or patient_id=?))
            """,Boolean.class,date,slot,doctor,patient)))
            throw new DuplicateResourceException("This time is reserved for payment. Choose another slot.");
    }

    @Override public void requireConfirmation(long patient,long hospital,long doctor,LocalDate date,LocalTime slot,Long followUp) {
        available(patient,doctor,date,slot);
        if(followUp!=null && db.queryForObject("""
            select exists(select from billing_orders where follow_up_id=? and holding and expires_at>clock_timestamp())
            """,Boolean.class,followUp)) throw new DuplicateResourceException("This follow-up is reserved for payment.");
        long fee=price(hospital,doctor,followUp);
        if(fee==0) return;
        // CONFIRMING exists only inside the capture transaction and is never committed.
        if(!Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from billing_orders where state='CONFIRMING' and captured_at is not null
            and method='RAZORPAY' and not walk_in and patient_id=? and hospital_id=? and doctor_id=?
            and visit_date=? and slot=? and follow_up_id is not distinct from ? and fee_paise=?)
            """,Boolean.class,patient,hospital,doctor,date,slot,followUp,fee)))
            throw new InvalidOperationException("Complete verified payment before booking this appointment.");
    }

    @Override public void checkMove(Appointment a,LocalDate date,LocalTime slot) {
        long doctor=a.getDoctor().getId();
        available(a.getPatient().getId(),doctor,date,slot);
        var paid=db.queryForList("select fee_paise from billing_orders where appointment_id=? and state='SUCCESS' for update",
                Long.class,a.getId());
        if(paid.isEmpty()) return; // No retroactive charge.
        long difference=price(a.getHospital().getId(),doctor,a.getFollowUpId())-paid.getFirst();
        if(difference!=0) throw new InvalidOperationException("Fee difference INR "+
            java.math.BigDecimal.valueOf(difference,2)+". Contact billing for approval. No changes were made.");
        if(Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from billing_refunds f join billing_orders b on b.ref=f.ref
            where b.appointment_id=? and f.state<>'FAILED')
            """,Boolean.class,a.getId()))) throw new InvalidOperationException("Contact billing before moving a refunded visit.");
    }
}

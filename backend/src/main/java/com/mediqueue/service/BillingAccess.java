package com.mediqueue.service;

import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
@Profile("local & !beta")
public class BillingAccess {
    private final JdbcTemplate db;
    private final Reception reception;
    BillingAccess(JdbcTemplate db,Reception reception) { this.db=db; this.reception=reception; }

    record Actor(long id,String role,String email,Long site) {
        boolean system() { return role.equals("SYSTEM_ADMIN"); }
        boolean desk() { return role.equals("RECEPTIONIST"); }
        boolean patient() { return role.equals("PATIENT"); }
        void require(boolean allowed) { if(!allowed) throw denied(); }
    }
    static AccessDeniedException denied() { return new AccessDeniedException("Billing access unavailable."); }
    Actor actor(String email,boolean write) {
        var a=db.query("""
            select id,role from users where lower(email)=lower(?) and is_active
              and (role<>'PATIENT' or email_verified_at is not null)
              and role in ('PATIENT','RECEPTIONIST','HOSPITAL_ADMIN','SYSTEM_ADMIN')
            """,(r,i)->new Actor(r.getLong(1),r.getString(2),email,null),email)
            .stream().findFirst().orElseThrow(BillingAccess::denied);
        if(write && db.queryForObject("""
            insert into billing_limits values(?,now(),1) on conflict(actor) do update set
            hits=case when billing_limits.since<now()-interval '1 minute' then 1 else billing_limits.hits+1 end,
            since=case when billing_limits.since<now()-interval '1 minute' then now() else billing_limits.since end returning hits
            """,Integer.class,a.id)>30) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        return a.desk()?new Actor(a.id,a.role,email,reception.staff(email).hospital()):a;
    }
    private static final String SCOPE="""
        ((?='SYSTEM_ADMIN') or (?='HOSPITAL_ADMIN' and h.admin_user_id=? and h.is_active)
         or (?='PATIENT' and not b.walk_in and b.payer_id=?)
         or (?='RECEPTIONIST' and b.walk_in and b.hospital_id=? and b.payer_id=?))
        """;
    List<Map<String,Object>> rows(Actor actor,UUID ref,Long hospital) {
        return db.queryForList("""
            select b.ref,b.hospital_id,h.name hospital,d.full_name doctor,b.doctor_id,
             case when ? then null else p.full_name end patient,b.created_at,b.expires_at,b.visit_date::text visit_date,
             b.slot::text slot,b.fee_paise,b.method,b.state,b.review,b.walk_in,b.gateway_payment,b.captured_at,
             b.appointment_id,r.number receipt,a.queue_token,a.status visit_status,
             (b.holding and b.expires_at>clock_timestamp()) reserved,
             coalesce(f.processed,0)::bigint refunded,coalesce(f.pending,0)::bigint refund_pending,
             coalesce(f.failed,0) refund_failures,coalesce(attempts.failures,0) failed_attempts,f.history refund_history,
             to_char(coalesce(b.captured_at,b.created_at) at time zone 'Asia/Kolkata','YYYY-MM-DD') as day
            from billing_orders b join hospitals h on h.id=b.hospital_id join doctors d on d.id=b.doctor_id
            join patients p on p.id=b.patient_id left join appointments a on a.id=b.appointment_id
            left join billing_receipts r on r.ref=b.ref
            left join lateral (select sum(amount) filter(where state='PROCESSED') processed,
              sum(amount) filter(where state in ('PENDING','SUBMITTING','REVIEW')) pending,
              count(*) filter(where state='FAILED') failed,
              string_agg(concat(to_char(created_at at time zone 'Asia/Kolkata','DD Mon YYYY'),' · INR ',
                (amount/100.0)::numeric(12,2),' · ',case state when 'REVIEW' then 'Under review'
                when 'SUBMITTING' then 'Pending' else initcap(state) end),' / ' order by created_at) history
              from billing_refunds where ref=b.ref) f on true
            left join lateral (select count(*) failures from billing_attempts where ref=b.ref and status='failed') attempts on true
            where (?::uuid is null or b.ref=?) and (?::bigint is null or b.hospital_id=?) and
            """+SCOPE+" order by b.created_at desc",actor.system(),ref,ref,hospital,hospital,
            actor.role,actor.role,actor.id,actor.role,actor.id,actor.role,actor.site,actor.id);
    }
    Map<String,Object> require(Actor actor,UUID ref) {
        return rows(actor,ref,null).stream().findFirst().orElseThrow(BillingAccess::denied);
    }
    Map<String,Object> history(Actor a,Long site) {
        if(a.role.equals("HOSPITAL_ADMIN")) a.require(site!=null && !db.queryForList(
            "select id from hospitals where id=? and admin_user_id=? and is_active",site,a.id).isEmpty());
        var data=new LinkedHashMap<String,Object>();
        data.put("orders",rows(a,null,site));
        if(a.system()) {
            data.put("webhooks",db.queryForList("select kind,state,updated_at from billing_events where state<>'DONE' order by updated_at desc limit 50"));
            data.put("missing",db.queryForList("""
                select a.id,a.hospital_id from appointments a where a.billing_fee_paise>0 and not exists
                (select from billing_orders b where b.appointment_id=a.id and b.state='SUCCESS' and b.fee_paise=a.billing_fee_paise
                  and b.captured_at is not null and b.gateway_payment is not null)
                """));
            data.put("audit",db.queryForList("select ref,event,recorded_at,actor from billing_audit order by id desc limit 100"));
            data.put("refunds",db.queryForList("select * from billing_refunds order by created_at desc"));
        }
        return data;
    }
    byte[] receipt(Actor a,UUID ref) {
        a.require(!a.system());
        require(a,ref);
        return db.query("select document from billing_receipts where ref=?",(r,i)->r.getBytes(1),ref)
            .stream().findFirst().orElseThrow(BillingAccess::denied);
    }
}

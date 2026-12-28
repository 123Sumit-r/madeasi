package com.mediqueue.service;

import com.mediqueue.service.BillingAccess.Actor;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import static com.mediqueue.service.BillingService.invalid;
import static com.mediqueue.service.RazorpayGateway.*;

@Service
@Profile("local & !beta")
public class BillingReconciliation {
    private final BillingService billing;
    private final JdbcTemplate db;
    private final RazorpayGateway api;

    BillingReconciliation(BillingService billing) {
        this.billing=billing; db=billing.db; api=billing.gateway;
    }
    public record Approval(@NotNull UUID requestId,@Positive long amount,@NotBlank @Size(max=200) String reason,
                           @AssertTrue boolean approved) {}

    void approve(Actor actor,UUID ref,Approval request) {
        actor.require(actor.system());
        if(!api.refundsEnabled()) throw BillingAccess.denied();
        billing.access.require(actor,ref);
        var order=billing.get(ref,false);
        if(order.payment()==null) throw invalid("A verified Razorpay payment is required.");
        UUID key=request.requestId();
        var payment=api.payment(order.payment());
        boolean submit=billing.tx.execute(t->{
            var o=billing.get(ref,true);
            var prior=db.queryForList("select * from billing_refunds where request_id=?",key);
            if(!prior.isEmpty()) {
                var row=prior.getFirst();
                actor.require(ref.equals(row.get("ref")) && Objects.equals(request.amount(),row.get("amount"))
                    && request.reason().equals(row.get("reason")) && Objects.equals(actor.id(),row.get("actor")));
                return false;
            }
            if(!Set.of("CANCELLED","EMERGENCY_LEAVE","NO_SHOW","Confirmation unavailable","Arrival not completed")
                .contains(Objects.toString(o.review(),"")) || !o.payment().equals(payment.path("id").asString(""))
                || !o.gatewayOrder().equals(payment.path("order_id").asString("")) || o.fee()!=amount(payment,"amount")
                || !"INR".equals(payment.path("currency").asString("")) || !"captured".equals(payment.path("status").asString(""))
                || !payment.path("captured").asBoolean(false)) throw invalid("This payment is not eligible for an approved refund.");
            var balance=db.queryForMap("""
                select coalesce(sum(amount) filter(where state='PROCESSED'),0)::bigint done,
                 count(*) filter(where state not in ('PROCESSED','FAILED')) pending from billing_refunds where ref=?
                """,ref);
            long done=(Long)balance.get("done");
            if((Long)balance.get("pending")!=0 || amount(payment,"amount_refunded")!=done || request.amount()>o.fee()-done)
                throw invalid("Review pending refunds and the remaining balance.");
            db.update("insert into billing_refunds(request_id,ref,actor,amount,reason,state) values(?,?,?,?,?,'SUBMITTING')",
                key,ref,actor.id(),request.amount(),request.reason());
            return true;
        });
        if(!submit) return;
        try {
            var created=api.refund(order.payment(),request.amount(),key);
            String refund=id(created.path("id").asString(""),"rfnd");
            if(!order.payment().equals(created.path("payment_id").asString("")) || request.amount()!=amount(created,"amount"))
                throw invalid("Refund mismatch.");
            db.update("update billing_refunds set state='PENDING',gateway_refund=? where request_id=? and state='SUBMITTING'",refund,key);
        } catch(RuntimeException ex) {
            db.update("update billing_refunds set state='REVIEW' where request_id=? and state='SUBMITTING'",key);
        }
    }
    void check(UUID ref) {
        billing.refresh(ref);
        for(String refund:db.queryForList("""
            select gateway_refund from billing_refunds where ref=? and gateway_refund is not null and state<>'PROCESSED'
            """,String.class,ref)) reconcileRefund(refund);
    }
    void reconcileRefund(String refund) {
        var f=api.refund(refund);
        if(!refund.equals(f.path("id").asString("")) || !"INR".equals(f.path("currency").asString("")))
            throw invalid("Refund mismatch.");
        String payment=id(f.path("payment_id").asString(""),"pay");
        String state=switch(f.path("status").asString("")) {
            case "processed" -> "PROCESSED";
            case "failed" -> "FAILED";
            default -> "PENDING";
        };
        billing.tx.executeWithoutResult(t->{
            var refs=db.queryForList("select ref from billing_orders where gateway_payment=? for update",UUID.class,payment);
            if(refs.isEmpty()) return;
            UUID ref=refs.getFirst();
            int found=db.update("""
                update billing_refunds set gateway_refund=?,state=case
                 when state='PROCESSED' or (state='FAILED' and ?='PENDING') then state else ? end,updated_at=now()
                where ref=? and amount=? and (gateway_refund=? or (gateway_refund is null and request_id::text=?))
                """,refund,state,state,ref,amount(f,"amount"),refund,f.path("receipt").asString(""));
            if(found==0) billing.review(ref,"External refund");
        });
    }
    void webhook(byte[] raw,String signature,String eventId) {
        if(raw.length>262144 || !api.event(raw,signature)) throw BillingAccess.denied();
        if(eventId!=null && !eventId.matches("[A-Za-z0-9_-]{1,160}")) throw invalid("Invalid event ID.");
        String hash=digest(raw);
        var root=api.json.readTree(raw);
        String kind=root.path("event").asString("");
        if(!Set.of("payment.authorized","payment.captured","payment.failed","order.paid",
            "refund.processed","refund.failed").contains(kind)) return;
        // The Test merchant can notify QA about another installation. Ignore foreign
        // orders before writing a digest or event ID, or calling any provider API.
        var payload=root.path("payload");
        if(kind.startsWith("refund.")) {
            String payment=id(payload.path("refund").path("entity").path("payment_id").asString(""),"pay");
            if(db.queryForList("select 1 from billing_orders where gateway_payment=?",payment).isEmpty()) return;
        } else {
            String order=id(payload.path("payment").path("entity").path("order_id")
                .asString(payload.path("order").path("entity").path("id").asString("")),"order");
            if(db.queryForList("select 1 from billing_orders where gateway_order=?",order).isEmpty()) return;
        }
        int claimed=db.update("""
            insert into billing_events(digest,event_id,kind,state) values(?,?,?,'WORKING') on conflict do nothing
            """,hash,eventId,kind);
        if(claimed==0) {
            if(db.update("""
                update billing_events set state='WORKING',updated_at=now() where digest=? and
                  (state='FAILED' or (state='WORKING' and updated_at<now()-interval '2 minutes'))
                """,hash)==0) {
                if(!db.queryForList("select 1 from billing_events where digest=? and state='WORKING'",hash).isEmpty())
                    throw invalid("Event is already processing.");
                return;
            }
        }
        try {
            if(kind.startsWith("refund.")) reconcileRefund(id(payload.path("refund").path("entity").path("id").asString(""),"rfnd"));
            else {
                var p=payload.path("payment").path("entity");
                String order=id(p.path("order_id").asString(payload.path("order").path("entity").path("id").asString("")),"order");
                var refs=db.queryForList("select ref from billing_orders where gateway_order=?",UUID.class,order);
                if(refs.isEmpty()) throw invalid("Order unavailable.");
                if(p.has("id")) billing.fetch(refs.getFirst(),id(p.path("id").asString(""),"pay"));
                else billing.refresh(refs.getFirst());
            }
            // Correlate only verified events with a local order, without persisting the provider payload.
            var payment=payload.path("payment").path("entity");
            var orderId=payment.path("order_id").asString(payload.path("order").path("entity").path("id").asString(""));
            var refundId=payload.path("refund").path("entity").path("id").asString("");
            billing.tx.executeWithoutResult(t->{
                db.update("update billing_events set state='DONE',updated_at=now() where digest=?",hash);
                db.update("""
                    insert into billing_audit(ref,event)
                    select ref,? from billing_orders where gateway_order=?
                    or ref in (select ref from billing_refunds where gateway_refund=?)
                    ""","WEBHOOK "+hash,kind.startsWith("refund.")?"":orderId,kind.startsWith("refund.")?refundId:"");
            });
        } catch(RuntimeException ex) {
            db.update("update billing_events set state='FAILED',updated_at=now() where digest=?",hash);
            throw invalid("Retry event delivery.");
        }
    }
}

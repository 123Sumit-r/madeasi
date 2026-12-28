package com.mediqueue.service;

import com.mediqueue.exception.InvalidOperationException;
import java.io.*;
import java.math.BigDecimal;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !beta")
public class BillingLedger {
    private final JdbcTemplate db;
    BillingLedger(JdbcTemplate db) { this.db=db; }

    @Transactional
    public void manual(Reception.Staff staff,long patient,Reception.WalkIn request,Reception.Ticket ticket,long fee) {
        String external=null;
        if("EXTERNAL".equals(request.method())) {
            external=Objects.toString(request.externalRef(),"").strip();
            if(!external.matches("[a-zA-Z0-9/_-]{3,80}"))
                throw new InvalidOperationException("Enter the external receipt reference.");
        }
        UUID ref=UUID.randomUUID();
        db.update("""
            insert into billing_orders(ref,hospital_id,doctor_id,payer_id,patient_id,visit_date,slot,visit_type,
                walk_in,fee_paise,method,external_ref,expires_at,holding,state,captured_at)
            select ?,hospital_id,doctor_id,?,?,appointment_date,slot_time,appointment_type,true,?,?,?,
                now(),false,'CONFIRMING',clock_timestamp() from appointments where id=?
            """,ref,staff.user(),patient,fee,request.method(),external,ticket.id());
        audit(ref,staff.user(),"MANUAL COLLECTION");
        complete(ref,ticket.id());
    }
    void audit(UUID ref,long actor,String event) {
        db.update("insert into billing_audit(ref,actor,event) values(?,?,?)",ref,actor,event);
    }

    @Transactional
    public void complete(UUID ref,long appointment) {
        Long payment=db.queryForObject("""
            insert into payments(appointment_id,patient_id,hospital_id,payment_reference,gateway_order_id,
                gateway_payment_id,payment_category,amount,currency,payment_method,status,paid_at)
            select ?,patient_id,hospital_id,'MQ29-'||ref,gateway_order,gateway_payment,'OPD_CONSULTATION',
                fee_paise/100.0,'INR',case when method='CASH' then 'CASH' end,'SUCCESS',captured_at
            from billing_orders where ref=? and state='CONFIRMING' returning id
            """,Long.class,appointment,ref);
        db.update("update billing_orders set state='SUCCESS',review=null,appointment_id=?,payment_id=? where ref=?",
            appointment,payment,ref);
        Long number=db.queryForObject("insert into billing_receipts(ref) values(?) returning number",Long.class,ref);
        var row=db.queryForMap("""
            select h.name hospital, concat_ws(', ',h.address_line,h.city,h.state,h.pincode) address,
                d.full_name doctor,p.full_name patient,b.method,b.gateway_payment,b.fee_paise,
                to_char(b.captured_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI:SS') paid,
                to_char(b.visit_date+b.slot,'DD Mon YYYY HH24:MI') visit
            from billing_orders b join hospitals h on h.id=b.hospital_id join patients p on p.id=b.patient_id
            join doctors d on d.id=b.doctor_id where b.ref=?
            """,ref);
        db.update("update billing_receipts set document=? where ref=?",pdf(row,number,appointment),ref);
        db.update("delete from billing_drafts where ref=?",ref);
        db.update("""
            insert into notifications(user_id,appointment_id,channel,notification_type,recipient_address,subject,message_body,status)
            select distinct u,appointment_id,'IN_APP','PAYMENT','user:'||u,'Appointment confirmed',
             'Payment received for appointment #'||appointment_id||'. Check My Appointments for details.','DELIVERED'
            from billing_orders b join patients p on p.id=b.patient_id,
             lateral unnest(array[p.user_id,case when not b.walk_in then b.payer_id end]) u where b.ref=? and u is not null
            """,ref);
    }

    private byte[] pdf(Map<String,Object> r,long number,long appointment) {
        boolean test="RAZORPAY".equals(r.get("method"));
        String inr="INR "+BigDecimal.valueOf((Long)r.get("fee_paise"),2);
        try(var doc=new PDDocument(); var out=new ByteArrayOutputStream()) {
            var page=new PDPage();
            doc.addPage(page);
            var font=PDType0Font.load(doc,new File(System.getProperty("os.name").startsWith("Windows")
                ?"C:/Windows/Fonts/arial.ttf":"/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"));
            try(var c=new PDPageContentStream(doc,page)) {
                c.setNonStrokingColor(new java.awt.Color(15,67,111));
                c.beginText();
                c.newLineAtOffset(45,735);
                c.setFont(font,22);
                c.showText("MADEASI     /     Receipt MQ-"+number);
                c.newLineAtOffset(0,-40);
                c.setFont(font,12);
                for(String line:List.of(test?"TEST PAYMENT — NOT A REAL MONEY TRANSACTION":"Staff-recorded payment",
                    ""+r.get("hospital"),""+r.get("address"),"Doctor    "+r.get("doctor"),"Patient    "+r.get("patient"),
                    "Appointment #"+appointment+"    /    "+r.get("visit")+" IST","Consultation fee    "+inr,
                    "Total paid    "+inr,"Payment successful    /    "+(test?"Razorpay Test    "+r.get("gateway_payment"):
                    "EXTERNAL".equals(r.get("method"))?"External (manual)":"Cash"),"Recorded    "+r.get("paid")+" IST",
                    "Original receipt. See payment history for subsequent refunds.")) {
                    StringBuilder part=new StringBuilder();
                    float width=0;
                    for(int cp:line.codePoints().toArray()) {
                        String s=Character.isISOControl(cp)?" ":Character.toString(cp);
                        float w;
                        try { w=font.getStringWidth(s); } catch(IllegalArgumentException e) { s="?"; w=font.getStringWidth(s); }
                        if((width+w)*12>515000) {
                            c.showText(part.toString()); c.newLineAtOffset(0,-16); part.setLength(0); width=0;
                        }
                        part.append(s); width+=w;
                    }
                    c.showText(part.toString()); c.newLineAtOffset(0,-29);
                }
                c.endText();
            }
            doc.save(out);
            return out.toByteArray();
        } catch(IOException ex) { throw new IllegalStateException("Receipt generation unavailable."); }
    }
}

package com.mediqueue.service;

import jakarta.validation.Valid;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("local & !beta")
@RequestMapping("/api")
public class BillingController {
    private final BillingService service;
    private final BillingAccess access;
    private final BillingReconciliation reconciliation;
    BillingController(BillingService service,BillingAccess access,BillingReconciliation reconciliation) {
        this.service=service; this.access=access; this.reconciliation=reconciliation;
    }

    @GetMapping("/v1/billing/quote")
    @PreAuthorize("hasRole('PATIENT')")
    public Object quote(Principal p,@RequestParam long hospital,@RequestParam long doctor,@RequestParam(required=false) Long follow) {
        return service.quote(access.actor(p.getName(),false),hospital,doctor,follow);
    }
    @PostMapping("/v1/billing/orders")
    @PreAuthorize("hasRole('PATIENT')")
    public Object order(Principal p,@Valid @RequestBody BillingService.Intent intent) {
        return service.reserve(access.actor(p.getName(),true),intent,null);
    }
    @PostMapping("/v1/reception/billing/orders")
    @PreAuthorize("hasRole('RECEPTIONIST')")
    public Object walk(Principal p,@Valid @RequestBody Reception.WalkIn visit) {
        return service.reserve(access.actor(p.getName(),true),null,visit);
    }
    @GetMapping({"/v1/billing","/v1/reception/billing"})
    @PreAuthorize("hasAnyRole('PATIENT','RECEPTIONIST','SYSTEM_ADMIN','HOSPITAL_ADMIN')")
    public Object history(Principal p,@RequestParam(required=false) Long hospital) {
        var actor=access.actor(p.getName(),false);
        service.expire();
        var data=access.history(actor,hospital);
        data.put("enabled",service.gateway.enabled());
        data.put("refundsEnabled",service.gateway.refundsEnabled());
        return data;
    }
    @GetMapping({"/v1/billing/{ref}/receipt","/v1/reception/billing/{ref}/receipt"})
    @PreAuthorize("hasAnyRole('PATIENT','RECEPTIONIST','HOSPITAL_ADMIN')")
    public ResponseEntity<byte[]> receipt(Principal p,@PathVariable UUID ref) {
        byte[] pdf=access.receipt(access.actor(p.getName(),false),ref);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"MADEASI-receipt.pdf\"").body(pdf);
    }
    @PostMapping({"/v1/billing/{ref}/verify","/v1/reception/billing/{ref}/verify"})
    @PreAuthorize("hasAnyRole('PATIENT','RECEPTIONIST')")
    public Object verify(Principal p,@PathVariable UUID ref,@Valid @RequestBody BillingService.Proof proof) {
        var actor=access.actor(p.getName(),true);
        service.verify(actor,ref,proof);
        return service.result(actor,ref,false);
    }
    @PostMapping({"/v1/billing/{ref}/check","/v1/reception/billing/{ref}/check"})
    @PreAuthorize("hasAnyRole('PATIENT','RECEPTIONIST','SYSTEM_ADMIN','HOSPITAL_ADMIN')")
    public Object check(Principal p,@PathVariable UUID ref,@RequestParam(defaultValue="false") boolean resume) {
        var actor=access.actor(p.getName(),true);
        access.require(actor,ref);
        service.expire();
        reconciliation.check(ref);
        return service.result(actor,ref,resume);
    }
    public record Arrival(@jakarta.validation.constraints.AssertTrue boolean verified) {}
    @PostMapping("/v1/reception/billing/{ref}/admit")
    @PreAuthorize("hasRole('RECEPTIONIST')")
    public Object admit(Principal p,@PathVariable UUID ref,@Valid @RequestBody Arrival arrival) {
        var actor=access.actor(p.getName(),true);
        access.require(actor,ref);
        service.confirm(ref,actor);
        return service.result(actor,ref,false);
    }
    @PostMapping("/v1/billing/{ref}/refund")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public Object refund(Principal p,@PathVariable UUID ref,@Valid @RequestBody BillingReconciliation.Approval approval) {
        var actor=access.actor(p.getName(),true);
        reconciliation.approve(actor,ref,approval);
        return service.result(actor,ref,false);
    }
    @PostMapping(path="/payments/razorpay/webhook",consumes=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> webhook(@RequestBody byte[] raw,@RequestHeader("X-Razorpay-Signature") String signature,
            @RequestHeader(value="X-Razorpay-Event-Id",required=false) String eventId) {
        reconciliation.webhook(raw,signature,eventId);
        return ResponseEntity.ok().build();
    }
}

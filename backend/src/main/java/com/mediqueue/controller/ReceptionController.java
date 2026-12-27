package com.mediqueue.controller;

import com.mediqueue.service.Reception;
import com.mediqueue.service.Reception.*;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("local & !beta")
@RequestMapping("/api/v1")
public class ReceptionController {
    private final Reception desk;
    public ReceptionController(Reception desk) { this.desk=desk; }

    @GetMapping("/appointments/family")
    @PreAuthorize("hasRole('PATIENT')")
    public java.util.List<Member> members(Principal actor) { return desk.familyMembers(actor.getName()); }

    @PostMapping("/reception/matches")
    public java.util.List<Match> matches(Principal actor,@Valid @RequestBody ReviewIdentity request) {
        return desk.candidates(actor.getName(),request);
    }

    @PostMapping("/appointments/family")
    @PreAuthorize("hasRole('PATIENT')")
    public Map<String,Long> family(Principal actor,@Valid @RequestBody Family request) {
        return Map.of("id",desk.family(actor.getName(),request));
    }

    @GetMapping("/reception")
    public Map<String,Object> dashboard(Principal actor) { return desk.dashboard(actor.getName()); }

    @GetMapping("/reception/doctors/{doctor}/slots")
    public Map<String,Object> slots(Principal actor,@PathVariable long doctor) {
        return desk.slots(actor.getName(),doctor);
    }

    @PostMapping("/reception/verify")
    public Map<String,Object> verify(Principal actor,@Valid @RequestBody Lookup request) {
        return desk.verify(actor.getName(),request);
    }

    public record QuerySearch(@jakarta.validation.constraints.NotBlank String query) {}
    @PostMapping("/reception/online-search")
    public java.util.List<Map<String,Object>> onlineSearch(Principal actor,@Valid @RequestBody QuerySearch request) {
        return desk.searchOnlineArrivals(actor.getName(),request.query());
    }

    @PostMapping("/reception/identify")
    public Match identify(Principal actor,@Valid @RequestBody Search request) {
        return desk.identify(actor.getName(),request);
    }

    @PostMapping("/reception/check-in")
    public Ticket arrive(Principal actor,@Valid @RequestBody Arrival request) {
        return desk.arrive(actor.getName(),request);
    }

    @PostMapping("/reception/walk-in")
    public Ticket walkIn(Principal actor,@Valid @RequestBody WalkIn request) {
        return desk.walkIn(actor.getName(),request);
    }

    @PostMapping("/reception/doctors/{doctor}/next")
    public Ticket next(Principal actor,@PathVariable long doctor) { return desk.next(actor.getName(),doctor); }

    @PostMapping("/reception/doctors/{doctor}/queue-paused")
    public Map<String,Boolean> queuePaused(Principal actor,@PathVariable long doctor,@RequestParam boolean paused) {
        return Map.of("paused",desk.setQueuePaused(actor.getName(),doctor,paused));
    }

    @PostMapping("/reception/{id}/consent")
    public void consent(Principal actor,@PathVariable long id,@RequestParam boolean grant,
                        @Valid @RequestBody VerifyPatient patient) {
        desk.localConsent(actor.getName(),id,patient,grant);
    }

    @PostMapping(value="/reception/{id}/prescription/{version}/pdf",produces=MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> pdf(Principal actor,@PathVariable long id,@PathVariable int version,
                                      @RequestParam Output output,@Valid @RequestBody VerifyPatient patient) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=MADEASI-prescription.pdf")
            .contentType(MediaType.APPLICATION_PDF)
            .body(desk.export(actor.getName(),id,version,patient,output));
    }

    @PostMapping("/reception/{id}/prescription/{version}/handoff")
    public void handoff(Principal actor,@PathVariable long id,@PathVariable int version,
                        @Valid @RequestBody VerifyPatient patient) {
        desk.handoff(actor.getName(),id,version,patient);
    }

    @PostMapping("/reception/{id}/depart")
    public Ticket depart(Principal actor,@PathVariable long id) { return desk.depart(actor.getName(),id); }

    public record Review(String reason) {}
    @PostMapping("/reception/{id}/skip")
    public Map<String,Boolean> skip(Principal actor,@PathVariable long id,@RequestParam boolean skipped,
                                    @RequestBody Review request) {
        desk.skip(actor.getName(),id,request.reason(),skipped);
        return Map.of("skipped",skipped);
    }
    @PostMapping("/reception/{id}/no-show")
    public Ticket absent(Principal actor,@PathVariable long id,@RequestBody Review request) {
        return desk.absent(actor.getName(),id,request.reason());
    }
}

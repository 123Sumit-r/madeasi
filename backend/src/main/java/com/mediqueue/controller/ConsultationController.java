package com.mediqueue.controller;

import com.mediqueue.service.Consultations;
import com.mediqueue.dto.ClinicalNote;
import com.mediqueue.dto.PrescriptionPlan;
import org.springframework.http.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("local & accounts & !beta")
@RequestMapping("/api/v1/consultations")
@PreAuthorize("hasRole('DOCTOR')")
public class ConsultationController {
    private final Consultations visits;

    public ConsultationController(Consultations visits) { this.visits=visits; }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('PATIENT')")
    public Map<String,Object> mine(Principal user) {
        return visits.mine(user.getName());
    }

    @PostMapping("/{id}/consent")
    @PreAuthorize("hasRole('PATIENT')")
    public void consent(Principal user,@PathVariable long id,@RequestParam boolean grant) {
        visits.consent(user.getName(),id,grant);
    }

    @GetMapping("/current")
    public Map<String,Object> current(Principal user) {
        return visits.current(user.getName());
    }

    @PostMapping("/{id}/start")
    public void start(Principal user,@PathVariable long id) {
        visits.start(user.getName(),id);
    }

    @GetMapping("/{id}")
    public Map<String,Object> chart(Principal user,@PathVariable long id) {
        return visits.chart(user.getName(),id);
    }

    @PutMapping("/{id}/draft")
    public long save(Principal user,@PathVariable long id,@RequestParam long revision,
                     @Valid @RequestBody ClinicalNote note) {
        return visits.save(user.getName(),id,revision,note);
    }

    @PostMapping("/{id}/request")
    public void request(Principal user,@PathVariable long id) {
        visits.request(user.getName(),id);
    }

    @GetMapping("/{id}/history")
    public List<Map<String,Object>> history(Principal user,@PathVariable long id) {
        return visits.history(user.getName(),id);
    }

    @GetMapping("/{id}/access")
    public Map<String,Object> access(Principal user,@PathVariable long id) {
        return visits.access(user.getName(),id);
    }

    @PostMapping("/{id}/complete")
    public void complete(Principal user,@PathVariable long id,@RequestParam long revision) {
        visits.complete(user.getName(),id,revision);
    }

    public record Amendment(@NotBlank @Size(max=500) @Pattern(regexp=ClinicalNote.TEXT) String reason,
                            @NotBlank @Size(max=2000) @Pattern(regexp=ClinicalNote.TEXT) String correction) {
        @Override public String toString() { return "Amendment [redacted]"; }
    }

    @PostMapping("/{id}/amendments")
    public void amend(Principal user,@PathVariable long id,@Valid @RequestBody Amendment amendment) {
        visits.amend(user.getName(),id,amendment.reason(),amendment.correction());
    }

    @GetMapping("/{id}/prescription-status")
    public Map<String,Object> status(Principal user,@PathVariable long id) {
        return visits.prescriptionStatus(user.getName(),id);
    }

    public record Revision(@NotBlank @Size(max=500) @Pattern(regexp=ClinicalNote.TEXT) String reason,
                           @Valid @NotNull PrescriptionPlan replacement) {
        @Override public String toString() { return "Revision [redacted]"; }
    }
    public record Cancellation(@NotBlank @Size(max=500) @Pattern(regexp=ClinicalNote.TEXT) String reason) {
        @Override public String toString() { return "Cancellation [redacted]"; }
    }

    @PostMapping("/{id}/prescription/revise")
    public void revise(Principal user,@PathVariable long id,@RequestParam int version,@Valid @RequestBody Revision body) {
        visits.retire(user.getName(),id,version,body.reason(),body.replacement());
    }

    @PostMapping("/{id}/prescription/cancel")
    public void cancel(Principal user,@PathVariable long id,@RequestParam int version,@Valid @RequestBody Cancellation body) {
        visits.retire(user.getName(),id,version,body.reason(),null);
    }

    @GetMapping(value="/prescriptions/{key}/pdf",produces=MediaType.APPLICATION_PDF_VALUE)
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<byte[]> download(Principal user,@PathVariable long key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"MADEASI-prescription.pdf\"")
                .contentType(MediaType.APPLICATION_PDF).body(visits.prescriptionPdf(user.getName(),key));
    }
}

package com.mediqueue.controller;

import com.mediqueue.service.FamilyMemberService;
import com.mediqueue.service.FamilyMemberService.FamilyMemberSummary;
import com.mediqueue.service.FamilyMemberService.LinkExistingRequest;
import com.mediqueue.service.FamilyMemberService.NewMemberRequest;
import com.mediqueue.service.FamilyMemberService.UpdateMemberRequest;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local & !beta")
@RequestMapping("/api/v1/family-members")
@PreAuthorize("hasRole('PATIENT')")
public class FamilyMemberController {

    private final FamilyMemberService service;

    public FamilyMemberController(FamilyMemberService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> list(Principal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.listMyFamily(principal.getName()));
    }

    @PostMapping("/new")
    public ResponseEntity<FamilyMemberSummary> addNewDependent(
            Principal principal,
            @Valid @RequestBody NewMemberRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.addNewDependent(principal.getName(), request));
    }

    @PostMapping("/link")
    public ResponseEntity<FamilyMemberSummary> linkExistingPatient(
            Principal principal,
            @Valid @RequestBody LinkExistingRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.linkExistingPatient(principal.getName(), request));
    }

    @PutMapping("/{linkId}")
    public ResponseEntity<FamilyMemberSummary> updateMember(
            Principal principal,
            @PathVariable long linkId,
            @Valid @RequestBody UpdateMemberRequest request) {
        return ResponseEntity.ok(service.updateFamilyMember(principal.getName(), linkId, request));
    }

    @PatchMapping("/{linkId}/respond")
    public ResponseEntity<Void> respondToIncomingLink(
            Principal principal,
            @PathVariable long linkId,
            @RequestParam boolean approve) {
        service.respondToIncomingLink(principal.getName(), linkId, approve);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{linkId}/medical-access")
    public ResponseEntity<Void> updateMedicalAccess(
            Principal principal,
            @PathVariable long linkId,
            @RequestParam boolean grant) {
        service.updateMedicalAccess(principal.getName(), linkId, grant);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{linkId}")
    public ResponseEntity<Void> unlink(
            Principal principal,
            @PathVariable long linkId) {
        service.unlinkFamilyMember(principal.getName(), linkId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{linkId}/overview")
    public ResponseEntity<Map<String, Object>> memberOverview(
            Principal principal,
            @PathVariable long linkId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.memberOverview(principal.getName(), linkId));
    }

    @GetMapping("/{linkId}/medical-history")
    public ResponseEntity<List<Map<String, Object>>> memberMedicalHistory(
            Principal principal,
            @PathVariable long linkId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.authorizedMedicalHistory(principal.getName(), linkId));
    }

    @GetMapping("/{linkId}/health-records")
    public ResponseEntity<Map<String, Object>> memberHealthRecords(
            Principal principal,
            @PathVariable long linkId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.authorizedHealthRecords(principal.getName(), linkId));
    }

    @GetMapping(value = "/{linkId}/prescriptions/{versionId}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> memberPrescriptionPdf(
            Principal principal,
            @PathVariable long linkId,
            @PathVariable long versionId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"MADEASI-prescription.pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(service.authorizedPrescriptionPdf(principal.getName(), linkId, versionId));
    }
}

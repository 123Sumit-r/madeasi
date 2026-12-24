package com.mediqueue.controller;

import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.service.DoctorApplications;
import com.mediqueue.service.HospitalApplications.Status;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartHttpServletRequest;

@RestController
@Profile("local & accounts & !beta")
@RequestMapping("/api/v1/doctor-applications")
public class DoctorApplicationController {
    private final DoctorApplications service;
    private final com.mediqueue.account.AccountMail mail;
    public DoctorApplicationController(DoctorApplications service,com.mediqueue.account.AccountMail mail) {
        this.service=service;
        this.mail=mail;
    }

    public record Account(@NotBlank @Size(min=2,max=150) String name,
            @NotBlank @Email @Size(max=255) String email,
            @NotNull @Pattern(regexp="(?:\\+91)?[6-9]\\d{9}") String mobile,
            @NotBlank @Size(max=72) String password, @NotBlank @Size(max=72) String confirmation,
            @Pattern(regexp="[A-Za-z0-9_-]{43}") String token) {
        @Override public String toString() { return "Doctor registration [redacted]"; }
    }
    public record Invite(@NotBlank @Size(min=2,max=150) String name,
            @NotBlank @Email @Size(max=255) String email, @NotBlank @Size(max=120) String department,
            @NotBlank @Size(max=120) String specialization, @Size(max=500) String message) {}
    public record Site(@Positive long hospitalId, @NotBlank @Size(max=120) String department,
            @NotNull @PositiveOrZero @Digits(integer=8,fraction=2) BigDecimal fee,
            @Valid @NotNull DoctorSchedule schedule) {}
    public record Details(@NotBlank @Pattern(regexp="[a-zA-Z0-9./ -]{4,100}") String registration,
            @NotBlank @Size(min=2,max=150) String authority, @Min(1900) int year,
            @NotBlank @Size(max=200) String qualification, @NotBlank @Size(max=120) String specialization,
            @Size(max=250) String additional, @NotNull @Min(0) @Max(80) Integer experience,
            @NotBlank @Size(max=2000) String biography, @NotBlank @Size(max=250) String languages,
            @NotBlank @Size(max=500) String conditions, @NotBlank @Size(max=500) String services,
            @Size(max=1398130) String photo, @Valid Site site) {}
    public record Decision(@NotNull Status status,@NotBlank @Size(max=1000) String reason,
                           @NotNull @PositiveOrZero Long revision) {}
    public record Assignment(@NotNull @PositiveOrZero Long revision, @NotBlank String status,
            @NotBlank @Size(max=500) String reason, @NotBlank @Size(max=120) String department,
            @NotNull @PositiveOrZero @Digits(integer=8,fraction=2) BigDecimal fee,
            @Valid DoctorSchedule schedule) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public void register(@Valid @RequestBody Account account) { service.register(account); }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('DOCTOR')")
    public Map<String,Object> mine(Principal p) { return service.mine(p.getName()); }

    @PutMapping("/mine/draft")
    @PreAuthorize("hasRole('DOCTOR')")
    public void saveDraft(Principal p,@RequestParam long revision,@Valid @RequestBody Details details) {
        service.saveDraft(p.getName(),revision,details);
    }

    @PutMapping("/mine")
    @PreAuthorize("hasRole('DOCTOR')")
    public void submit(Principal p,@RequestParam long revision,@Valid @RequestPart Details details,
                       MultipartHttpServletRequest request) {
        service.submit(p.getName(),revision,details,request.getMultiFileMap(),
                details.photo()==null ? null : ProfilePhoto.jpeg(details.photo()));
    }

    @GetMapping("/hospitals")
    @PreAuthorize("hasRole('DOCTOR')")
    public List<Map<String,Object>> hospitals(@RequestParam(defaultValue="") String q,
                                              @RequestParam(defaultValue="") String city) {
        return service.hospitals(q,city);
    }

    @PostMapping("/sites")
    @PreAuthorize("hasRole('DOCTOR')")
    public void join(Principal p,@Valid @RequestBody Site site) { service.join(p.getName(),site); }

    @PostMapping("/hospitals/{hospital}/invite")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public void invite(Principal p,@PathVariable long hospital,@Valid @RequestBody Invite invite) {
        // Only contact the configured transport after the invitation transaction commits.
        String token=service.invite(p.getName(),hospital,invite);
        if (!mail.doctorInvitation(invite.email().toLowerCase(Locale.ROOT),token,invite.message())) {
            service.deliveryFailed(p.getName(),token);
            throw new com.mediqueue.exception.InvalidOperationException(
                    "The configured provider could not accept this invitation. The link was revoked.");
        }
    }

    @GetMapping("/hospitals/{hospital}")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public Map<String,Object> roster(Principal p,@PathVariable long hospital) {
        return service.roster(p.getName(),hospital);
    }

    @PutMapping("/hospitals/{hospital}/{doctor}")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public void assign(Principal p,@PathVariable long hospital,@PathVariable long doctor,
                       @Valid @RequestBody Assignment assignment) {
        service.assign(p.getName(),hospital,doctor,assignment);
    }

    public record Cancellation(@NotNull @PositiveOrZero Long revision,@NotBlank @Size(max=500) String reason) {}

    @PostMapping("/hospitals/{hospital}/{doctor}/visits/{visit}/cancel")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public void cancel(Principal p,@PathVariable long hospital,@PathVariable long doctor,
                       @PathVariable long visit,@Valid @RequestBody Cancellation request) {
        service.cancel(p.getName(),hospital,doctor,visit,request);
    }

    @GetMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public List<Map<String,Object>> list(Principal p,@RequestParam(defaultValue="") String q,
            @RequestParam(defaultValue="") String specialization,@RequestParam(defaultValue="") String city,
            @RequestParam(defaultValue="") String hospital,@RequestParam(defaultValue="") String status,
            @RequestParam(defaultValue="0") int page) {
        return service.list(p.getName(),q,specialization,city,hospital,status,page);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public Map<String,Object> review(Principal p,@PathVariable long id) { return service.review(p.getName(),id); }

    @PostMapping("/{id}/decision")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public void decide(Principal p,@PathVariable long id,@Valid @RequestBody Decision decision) {
        service.decide(p.getName(),id,decision);
    }

    @GetMapping("/documents/{id}")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN','DOCTOR')")
    public ResponseEntity<byte[]> document(Principal p,@PathVariable long id) {
        var doc=service.document(p.getName(),id);
        String ext=switch(doc.type()) { case "image/jpeg"->".jpg"; case "image/png"->".png"; default->".pdf"; };
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options","nosniff")
                .header("Content-Security-Policy","sandbox; default-src 'none'")
                .header("Content-Disposition","attachment; filename=\"evidence-"+id+ext+"\"")
                .contentType(MediaType.parseMediaType(doc.type())).body(doc.bytes());
    }
}

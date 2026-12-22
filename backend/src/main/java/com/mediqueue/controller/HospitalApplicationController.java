package com.mediqueue.controller;

import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.service.HospitalApplications;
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
@RequestMapping("/api/v1/hospital-applications")
public class HospitalApplicationController {
    private final HospitalApplications applications;

    public HospitalApplicationController(HospitalApplications applications) {
        this.applications = applications;
    }

    public record Details(
            @NotBlank @Size(min=2,max=200) String name, @NotNull HospitalType hospitalType,
            @NotBlank @Pattern(regexp="[a-zA-Z0-9][a-zA-Z0-9./ -]{2,98}[a-zA-Z0-9]") String registration,
            @NotNull @Min(1000) Integer established, @NotBlank @Size(max=3000) String description,
            @NotBlank @Size(max=2000) String departments,
            @NotNull @Pattern(regexp="([01]\\d|2[0-3]):[0-5]\\d") String opens,
            @NotNull @Pattern(regexp="([01]\\d|2[0-3]):[0-5]\\d") String closes,
            @NotNull Boolean emergency,
            @NotBlank @Size(max=100) String state, @NotBlank @Size(max=100) String city,
            @NotBlank @Size(max=150) String locality, @NotBlank @Size(max=700) String address,
            @NotNull @Pattern(regexp="[1-9]\\d{5}") String pin,
            @DecimalMin("-90") @DecimalMax("90") BigDecimal latitude,
            @DecimalMin("-180") @DecimalMax("180") BigDecimal longitude,
            @NotBlank @Email @Size(max=255) String email, @NotNull @Pattern(regexp="\\+?[0-9]{10,15}") String phone,
            @Size(max=500) @Pattern(regexp="|https?://[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(/\\S*)?") String website,
            @NotBlank @Size(min=2,max=150) String representative) {}

    public record Account(@NotBlank @Email @Size(max=255) String adminEmail,
            @NotNull @Pattern(regexp="(?:\\+91)?[6-9]\\d{9}") String mobile,
            @NotBlank @Size(max=72) String password, @NotBlank @Size(max=72) String confirmation) {}

    public record Decision(@NotNull Status status, @NotBlank @Size(max=1000) String reason,
                           @NotNull @PositiveOrZero Long revision) {}

    public record Cancellation(@NotNull @PositiveOrZero Long revision, @NotBlank @Size(max=500) String reason) {}

    @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public void register(@Valid @RequestPart Details details, @Valid @RequestPart Account account,
                         @RequestParam(defaultValue="false") boolean draft, MultipartHttpServletRequest request) {
        applications.register(details,account,draft,request.getMultiFileMap());
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public Map<String,Object> mine(Principal caller) {
        return applications.mine(caller.getName());
    }

    @PutMapping(value="/mine",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('HOSPITAL_ADMIN')")
    public void save(Principal caller, @RequestParam long revision, @Valid @RequestPart Details details,
                     MultipartHttpServletRequest request) {
        applications.save(caller.getName(),revision,details,request.getMultiFileMap());
    }

    @GetMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public List<Map<String,Object>> list(Principal caller, @RequestParam(required=false) Status status,
            @RequestParam(defaultValue="") String city, @RequestParam(defaultValue="") String name) {
        return applications.list(caller.getName(),status,city,name);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public Map<String,Object> review(Principal caller,@PathVariable long id) {
        return applications.review(caller.getName(),id);
    }

    @PostMapping("/{id}/decision")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public void decide(Principal caller,@PathVariable long id,@Valid @RequestBody Decision decision) {
        applications.decide(caller.getName(),id,decision);
    }

    @GetMapping("/{id}/documents/{kind}")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN','HOSPITAL_ADMIN')")
    public ResponseEntity<byte[]> download(Principal caller,@PathVariable long id,@PathVariable String kind) {
        var doc = applications.document(caller.getName(),id,kind);
        var ext = switch(doc.type()) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            default -> ".pdf";
        };
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options","nosniff")
                .header("Content-Security-Policy","sandbox; default-src 'none'")
                .header("Content-Disposition","attachment; filename=\"" + kind + ext + "\"")
                .contentType(MediaType.parseMediaType(doc.type())).body(doc.bytes());
    }

    @PostMapping("/{id}/visits/{visit}/cancel")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public void cancel(Principal caller,@PathVariable long id,@PathVariable long visit,
                       @Valid @RequestBody Cancellation request) {
        applications.cancel(caller.getName(),id,visit,request);
    }
}

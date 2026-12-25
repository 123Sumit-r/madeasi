package com.mediqueue.controller;

import com.mediqueue.service.FollowUpService;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local & !beta")
@RequestMapping("/api/v1/follow-ups")
@PreAuthorize("hasRole('PATIENT')")
public class FollowUpController {

    public record CancelRequest(@Size(max = 500) String reason) {
    }

    private final FollowUpService followUps;

    public FollowUpController(FollowUpService followUps) {
        this.followUps = followUps;
    }

    @GetMapping("/mine")
    public ResponseEntity<List<Map<String, Object>>> mine(Principal principal) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(followUps.listMine(principal.getName()));
    }

    @GetMapping("/{id}/booking-context")
    public ResponseEntity<Map<String, Object>> bookingContext(Principal principal, @PathVariable long id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(followUps.prepareBooking(principal.getName(), id));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<Void> cancel(
            Principal principal,
            @PathVariable long id,
            @RequestBody(required = false) CancelRequest body) {
        followUps.cancelFollowUp(principal.getName(), id, body != null ? body.reason() : null);
        return ResponseEntity.noContent().build();
    }
}

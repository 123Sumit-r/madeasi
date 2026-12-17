package com.mediqueue.beta;

import jakarta.validation.Valid;
import java.security.Principal;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("beta")
@RequestMapping("/api/v1/beta/feedback")
public class BetaFeedbackController {
    private final BetaFeedbackService service;
    public BetaFeedbackController(BetaFeedbackService service) { this.service=service; }

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','HOSPITAL_ADMIN','SYSTEM_ADMIN')")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Long> submit(Principal principal, @Valid @RequestBody FeedbackRequest request) {
        return Map.of("id",service.submit(principal.getName(), request));
    }

    @GetMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public FeedbackResponse.Inbox inbox(@RequestParam(defaultValue="0") int page) {
        return service.inbox(page);
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void change(@PathVariable long id, @Valid @RequestBody FeedbackRequest.Change change) {
        service.change(id,change.status());
    }

    @ExceptionHandler(BetaFeedbackService.LimitReached.class)
    @ResponseStatus(HttpStatus.TOO_MANY_REQUESTS)
    public Map<String,String> limit() { return Map.of("message","Five submissions per hour are allowed."); }
}

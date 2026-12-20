package com.mediqueue.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@Profile("accounts")
class VerificationController {
    record Input(@NotNull @Pattern(regexp="[A-Za-z0-9_-]{43}") String token) {}
    private final EmailVerification verification;
    private final AccountOperations ops;
    VerificationController(EmailVerification verification, AccountOperations ops) {
        this.verification=verification;
        this.ops=ops;
    }

    @GetMapping("/verification-status")
    ResponseEntity<?> current(Principal principal) {
        if(!ops.allow("status",principal.getName(),240))return ResponseEntity.status(429).build();
        return ResponseEntity.ok(verification.status(principal.getName()));
    }

    @GetMapping("/verification-overview")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public Map<Long,Boolean> overview(@RequestParam List<Long> ids) {
        return verification.overview(ids);
    }

    @PostMapping("/resend-verification")
    ResponseEntity<?> resend(@Valid @RequestBody RecoveryController.EmailInput input,HttpServletRequest http) {
        if (!ops.allow("resend-peer",http.getRemoteAddr(),40)) return ResponseEntity.status(429).build();
        verification.queue(input.email(),true);
        return ResponseEntity.accepted().body(Map.of("message","If eligible, check your test inbox for a new link."));
    }

    @PostMapping("/verify-email")
    ResponseEntity<?> verify(Principal principal,@Valid @RequestBody Input input) {
        if (!ops.allow("verify-account",principal.getName(),12)) return ResponseEntity.status(429).build();
        verification.verify(principal.getName(),input.token());
        return ResponseEntity.noContent().build();
    }
}

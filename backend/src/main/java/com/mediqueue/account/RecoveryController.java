package com.mediqueue.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("accounts")
@RequestMapping("/api/v1/auth")
class RecoveryController {
    record EmailInput(@NotBlank @Size(max=255) @Email String email) {}
    record ResetInput(@NotNull @Pattern(regexp="[A-Za-z0-9_-]{43}") String token,
                      @NotBlank @Size(max=72) String newPassword,
                      @NotBlank @Size(max=72) String confirmPassword) {}
    private final AccountOperations ops;
    private final PasswordRecovery recovery;
    RecoveryController(AccountOperations ops,PasswordRecovery recovery) { this.ops=ops; this.recovery=recovery; }

    @PostMapping("/forgot-password")
    ResponseEntity<?> forgot(@Valid @RequestBody EmailInput request,HttpServletRequest http) {
        if (!ops.allow("forgot-ip",http.getRemoteAddr(),40)) return ResponseEntity.status(429).build();
        recovery.request(request.email());
        return ResponseEntity.accepted().body(Map.of("message",
                "If an eligible account exists for this email address, password reset instructions will be sent."));
    }

    @PostMapping("/reset-password")
    ResponseEntity<?> reset(@Valid @RequestBody ResetInput input,HttpServletRequest http) {
        if (!ops.allow("consume-ip",http.getRemoteAddr(),40)) return ResponseEntity.status(429).build();
        recovery.reset(input.token(),input.newPassword(),input.confirmPassword());
        return ResponseEntity.noContent().build();
    }
}

package com.mediqueue.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "Email or phone identifier is required")
        @JsonAlias({"email", "username", "phone"})
        String identifier,

        @NotBlank(message = "Password is required")
        String password,
        String newPassword
) {
    public LoginRequest(String identifier,String password) { this(identifier,password,null); }
    @Override public String toString() { return "LoginRequest[private]"; }
}

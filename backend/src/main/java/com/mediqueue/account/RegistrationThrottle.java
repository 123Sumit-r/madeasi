package com.mediqueue.account;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Profile("accounts")
class RegistrationThrottle extends OncePerRequestFilter {
    private final AccountOperations operations;

    RegistrationThrottle(AccountOperations operations) { this.operations = operations; }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                              FilterChain chain) throws ServletException, IOException {
        if ("POST".equals(request.getMethod()) && ("/api/v1/auth/register".equals(request.getServletPath())
                || "/api/v1/doctor-applications".equals(request.getServletPath())
                || request.getServletPath().matches("/api/v1/doctor-applications/hospitals/[^/]+/invite")
                || "/api/v1/hospital-applications".equals(request.getServletPath()))
                && !operations.allow("registration-peer", request.getRemoteAddr(), 40)) {
            response.setStatus(429);
            return;
        }
        chain.doFilter(request, response);
    }
}

package com.mediqueue.security;

import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.servlet.HandlerExceptionResolver;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http, org.springframework.core.env.Environment environment,
            ObjectProvider<JwtService> jwtServiceProvider,
            ObjectProvider<UserDetailsService> userDetailsServiceProvider,
            ObjectProvider<com.mediqueue.account.EmailVerification> verificationProvider,
            CorsConfigurationSource corsConfigurationSource,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver)
            throws Exception {
        var verification=verificationProvider.getIfAvailable();
        boolean consultations=environment.matchesProfiles("local & accounts & !beta");
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) ->
                                exceptionResolver.resolveException(request, response, null, authException))
                        .accessDeniedHandler((request, response, accessDeniedException) ->
                                exceptionResolver.resolveException(
                                        request, response, null, accessDeniedException))
                )
                .authorizeHttpRequests(routes -> routes
                        .requestMatchers(HttpMethod.POST,"/api/payments/razorpay/webhook").permitAll()
                        .requestMatchers(request -> consultations && request.getServletPath().startsWith("/api/v1/payments")
                                && !"GET".equals(request.getMethod())).denyAll()
                        .requestMatchers(request -> environment.matchesProfiles("local & !beta")
                                && "GET".equals(request.getMethod()) && "/api/live".equals(request.getServletPath()))
                        .permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/doctor-applications", "/api/v1/hospital-applications", "/api/v1/auth/register", "/api/v1/auth/login",
                                "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password",
                                "/api/v1/auth/resend-verification")
                        .permitAll()
                        .requestMatchers("/actuator/health", "/error")
                        .permitAll()
                        .requestMatchers("/api/v1/audit-logs/**")
                        .hasRole("SYSTEM_ADMIN")
                        .requestMatchers("/api/v1/reception/**").hasRole("RECEPTIONIST")
                        .requestMatchers(HttpMethod.GET,"/api/v1/auth/me","/api/v1/auth/verification-status")
                        .authenticated()
                        .requestMatchers(HttpMethod.POST,"/api/v1/auth/verify-email").authenticated()
                        .requestMatchers("/api/v1/**")
                        .access((supplier,context)->{
                            var auth=supplier.get();
                            boolean allowed=auth!=null && auth.isAuthenticated()
                                    && !(auth instanceof org.springframework.security.authentication.AnonymousAuthenticationToken);
                            if (allowed && auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_LAB_TECHNICIAN")))
                                allowed=consultations && context.getRequest().getServletPath().startsWith("/api/v1/lab/");
                            if (allowed && consultations) {
                                String path=context.getRequest().getServletPath();
                                if (auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_RECEPTIONIST")))
                                    allowed=false;
                                // Legacy record DTOs contain unrestricted notes. Local records use
                                // consent-checked projections. Profile data is only available to its owner.
                                if (path.equals("/api/v1/health-records") || path.startsWith("/api/v1/health-records/"))
                                    allowed=false;
                                if (path.startsWith("/api/v1/patients/") || path.equals("/api/v1/patients"))
                                    allowed=auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_PATIENT"));
                            }
                            if (allowed && verification!=null && auth.getAuthorities().stream()
                                    .anyMatch(a->a.getAuthority().equals("ROLE_PATIENT"))) {
                                allowed=verification.status(auth.getName()).emailVerified();
                            }
                            if (allowed && verification!=null && auth.getAuthorities().stream()
                                    .anyMatch(a->a.getAuthority().equals("ROLE_HOSPITAL_ADMIN"))) {
                                allowed=verification.hospitalAccess(auth.getName(),context.getRequest().getServletPath());
                            }
                            if (allowed && verification!=null && auth.getAuthorities().stream()
                                    .anyMatch(a->a.getAuthority().equals("ROLE_DOCTOR"))) {
                                allowed=verification.doctorAccess(auth.getName(),context.getRequest().getServletPath());
                            }
                            return new org.springframework.security.authorization.AuthorizationDecision(allowed);
                        })
                        .anyRequest()
                        .authenticated()
                );

        JwtService jwtService = jwtServiceProvider.getIfAvailable();
        UserDetailsService userDetailsService = userDetailsServiceProvider.getIfAvailable();
        if (jwtService != null && userDetailsService != null) {
            http.addFilterBefore(
                    new JwtAuthenticationFilter(jwtService, userDetailsService),
                    UsernamePasswordAuthenticationFilter.class
            );
        }

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.cors.allowed-origins:http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000}") String allowedOrigins) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(allowedOrigins.split(","))
                .stream()
                .map(String::trim)
                .filter(origin -> !origin.isBlank())
                .toList());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}

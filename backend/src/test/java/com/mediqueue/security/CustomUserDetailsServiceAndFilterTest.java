package com.mediqueue.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.repository.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

@ExtendWith(MockitoExtension.class)
class CustomUserDetailsServiceAndFilterTest {

    @Mock
    private UserRepository userRepository;

    private JwtService jwtService;
    private CustomUserDetailsService userDetailsService;
    private JwtAuthenticationFilter filter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        jwtService = new JwtService("test-secret-key-for-filter-and-userdetails-256bit", 3600000L);
        userDetailsService = new CustomUserDetailsService(userRepository);
        filter = new JwtAuthenticationFilter(jwtService, userDetailsService);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void customUserDetailsServiceLoadsActiveUserByEmailOrPhone() {
        User admin = new User();
        admin.setId(1L);
        admin.setEmail("admin@madeasi.org");
        admin.setPhone("+919999999999");
        admin.setPasswordHash("encoded");
        admin.setRole(UserRole.SYSTEM_ADMIN);
        admin.setIsActive(true);

        when(userRepository.findByEmailIgnoreCase("admin@madeasi.org"))
                .thenReturn(Optional.of(admin));
        when(userRepository.findByEmailIgnoreCase("+919999999999"))
                .thenReturn(Optional.empty());
        when(userRepository.findByPhone("+919999999999"))
                .thenReturn(Optional.of(admin));

        UserDetails byEmail = userDetailsService.loadUserByUsername("admin@madeasi.org");
        assertThat(byEmail.getUsername()).isEqualTo("admin@madeasi.org");
        assertThat(byEmail.isEnabled()).isTrue();
        assertThat(byEmail.getAuthorities())
                .extracting("authority")
                .containsExactly("ROLE_SYSTEM_ADMIN");

        UserDetails byPhone = userDetailsService.loadUserByUsername("+919999999999");
        assertThat(byPhone.getUsername()).isEqualTo("admin@madeasi.org");

        when(userRepository.findByEmailIgnoreCase("missing@madeasi.org"))
                .thenReturn(Optional.empty());
        when(userRepository.findByPhone("missing@madeasi.org"))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> userDetailsService.loadUserByUsername("missing@madeasi.org"))
                .isInstanceOf(UsernameNotFoundException.class);
    }

    @Test
    void jwtAuthenticationFilterSetsSecurityContextForValidBearerAndClearsForInvalid()
            throws Exception {
        User user = new User();
        user.setId(5L);
        user.setEmail("nurse@madeasi.org");
        user.setPasswordHash("encoded");
        user.setRole(UserRole.HOSPITAL_ADMIN);
        user.setIsActive(true);

        when(userRepository.findByEmailIgnoreCase("nurse@madeasi.org"))
                .thenReturn(Optional.of(user));

        String validJwt = jwtService.generateToken(user);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/audit-logs/1");
        request.addHeader("Authorization", "Bearer " + validJwt);
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, new MockFilterChain());

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
        assertThat(SecurityContextHolder.getContext().getAuthentication().getName())
                .isEqualTo("nurse@madeasi.org");
        assertThat(SecurityContextHolder.getContext().getAuthentication().getAuthorities())
                .isEqualTo(List.of(new SimpleGrantedAuthority("ROLE_HOSPITAL_ADMIN")));

        SecurityContextHolder.clearContext();

        MockHttpServletRequest badRequest = new MockHttpServletRequest("GET", "/api/v1/audit-logs/1");
        badRequest.addHeader("Authorization", "Bearer bad.jwt.token");
        filter.doFilter(badRequest, new MockHttpServletResponse(), new MockFilterChain());

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();

        JwtService expiredJwtService = new JwtService(
                "test-secret-key-for-filter-and-userdetails-256bit", -10_000L);
        String expiredJwt = expiredJwtService.generateToken(user);
        MockHttpServletRequest expiredRequest =
                new MockHttpServletRequest("GET", "/api/v1/auth/me");
        expiredRequest.addHeader("Authorization", "Bearer " + expiredJwt);
        filter.doFilter(expiredRequest, new MockHttpServletResponse(), new MockFilterChain());

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }
}

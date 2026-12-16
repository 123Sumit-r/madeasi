package com.mediqueue.security;

import com.mediqueue.entity.User;
import com.mediqueue.repository.UserRepository;
import java.util.List;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String identifier) throws UsernameNotFoundException {
        if (identifier == null || identifier.isBlank()) {
            throw new UsernameNotFoundException("User identifier must not be blank");
        }
        String normalized = identifier.trim();
        User user = userRepository.findByEmailIgnoreCase(normalized)
                .or(() -> userRepository.findByPhone(normalized))
                .orElseThrow(() -> new UsernameNotFoundException("User not found"));

        boolean active = Boolean.TRUE.equals(user.getIsActive());
        String roleAuthority = "ROLE_" + user.getRole().name();
        return org.springframework.security.core.userdetails.User.builder()
                .username(user.getEmail())
                .password(user.getPasswordHash())
                .disabled(!active)
                .authorities(List.of(new SimpleGrantedAuthority(roleAuthority)))
                .build();
    }
}

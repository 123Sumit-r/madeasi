package com.mediqueue.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.security.AccessControlService;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.UserService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(UserController.class)
@Import(SecurityConfig.class)
@WithMockUser(roles = "SYSTEM_ADMIN")
class UserControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean(name = "authz")
    private AccessControlService authz;

    @MockitoBean
    private UserService userService;

    private User sampleUser(Long id) {
        User user = new User();
        user.setId(id);
        user.setEmail("patient@madeasi.org");
        user.setPhone("+919876543210");
        user.setPasswordHash("bcrypt_hash");
        user.setRole(UserRole.PATIENT);
        user.setIsActive(true);
        user.setIsVerified(true);
        return user;
    }

    @Test
    void createUserReturnsCreatedWithoutPassword() throws Exception {
        when(userService.createUser(any(User.class))).thenReturn(sampleUser(1L));

        String payload = """
                {
                  "email": "patient@madeasi.org",
                  "phone": "+919876543210",
                  "password": "StrongPassword123!",
                  "role": "PATIENT"
                }
                """;

        mockMvc.perform(post("/api/v1/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.email").value("patient@madeasi.org"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist());
    }

    @Test
    void createUserInvalidPayloadReturnsBadRequest() throws Exception {
        String invalidPayload = """
                {
                  "email": "not-an-email",
                  "phone": "",
                  "password": "short",
                  "role": null
                }
                """;

        mockMvc.perform(post("/api/v1/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.validationErrors.email").exists())
                .andExpect(jsonPath("$.validationErrors.phone").exists())
                .andExpect(jsonPath("$.validationErrors.password").exists())
                .andExpect(jsonPath("$.validationErrors.role").exists());
    }

    @Test
    void createDuplicateEmailReturnsConflict() throws Exception {
        when(userService.createUser(any(User.class)))
                .thenThrow(new DuplicateResourceException("User", "email", "patient@madeasi.org"));

        String payload = """
                {
                  "email": "patient@madeasi.org",
                  "phone": "+919876543210",
                  "password": "StrongPassword123!",
                  "role": "PATIENT"
                }
                """;

        mockMvc.perform(post("/api/v1/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    void queryAndPatchUserEndpointsWork() throws Exception {
        User user = sampleUser(1L);
        when(userService.findByEmail("patient@madeasi.org")).thenReturn(Optional.of(user));
        when(userService.existsByEmail("patient@madeasi.org")).thenReturn(true);
        when(userService.getUsersByRole(UserRole.PATIENT, true, PageRequest.of(0, 20)))
                .thenReturn(new PageImpl<>(List.of(user), PageRequest.of(0, 20), 1));
        when(userService.updateVerificationStatus(1L, true)).thenReturn(user);
        when(userService.getUserById(999L))
                .thenThrow(new ResourceNotFoundException("User", "id", 999L));

        mockMvc.perform(get("/api/v1/users/by-email").param("email", "patient@madeasi.org"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1));

        mockMvc.perform(get("/api/v1/users/exists/email").param("email", "patient@madeasi.org"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exists").value(true));

        mockMvc.perform(get("/api/v1/users").param("role", "PATIENT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(patch("/api/v1/users/1/verification")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isVerified").value(true));

        mockMvc.perform(get("/api/v1/users/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}

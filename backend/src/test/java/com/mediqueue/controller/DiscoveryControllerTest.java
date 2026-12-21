package com.mediqueue.controller;

import com.mediqueue.dto.PagedResponse;
import com.mediqueue.security.SecurityConfig;
import com.mediqueue.service.DiscoveryService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("local")
@WebMvcTest(controllers = DiscoveryController.class, excludeFilters =
        @ComponentScan.Filter(type = FilterType.REGEX, pattern = "com.mediqueue.account.RegistrationThrottle"))
@Import(SecurityConfig.class)
class DiscoveryControllerTest {
    @Test @WithMockUser(roles="PATIENT")
    void optionsRequireNoSearchAndAreNotCached() throws Exception {
        when(service.options()).thenReturn(new DiscoveryService.Options(List.of(), List.of(), List.of(), List.of()));
        mvc.perform(get("/api/v1/search/options")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.languages").isEmpty()).andExpect(jsonPath("$.hospitals").isEmpty());
    }

    @Test @WithMockUser(roles="PATIENT")
    void exactCityBindsWithLanguageAndVisit() throws Exception {
        mvc.perform(get("/api/v1/search/doctors?city=North&language=Hindi&visit=TELECONSULT"))
                .andExpect(status().isOk());
        verify(service).doctors(argThat(q -> q.city().equals("North") && q.language().equals("Hindi")
                && q.visit().name().equals("TELECONSULT")));
    }

    @Test @WithMockUser(roles="HOSPITAL_ADMIN")
    void optionsUseTheSamePatientRoleCheck() throws Exception {
        mvc.perform(get("/api/v1/search/options")).andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Autowired MockMvc mvc;
    @MockitoBean DiscoveryService service;

    @Test void anonymousSearchIsRejected() throws Exception {
        mvc.perform(get("/api/v1/search/doctors")).andExpect(status().isUnauthorized());
    }

    @Test @WithMockUser(roles="DOCTOR")
    void onlyPatientsCanSearch() throws Exception {
        mvc.perform(get("/api/v1/search/hospitals")).andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test @WithMockUser(roles="PATIENT")
    void invalidParametersAreRejectedBeforeQuerying() throws Exception {
        for (String query : List.of("size=25", "page=-1", "minFee=-1", "maxFee=10.001",
                "experience=-1", "date=not-a-date", "sort=UNKNOWN", "hospitalId=0", "visit=UNKNOWN"))
            mvc.perform(get("/api/v1/search/doctors?" + query)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/search/hospitals?type=UNKNOWN")).andExpect(status().isBadRequest());
        verifyNoInteractions(service);
    }

    @Test @WithMockUser(roles="PATIENT")
    void validFiltersBindTogetherAndResultsAreNotCached() throws Exception {
        when(service.doctors(any())).thenReturn(new PagedResponse<>(List.of(),0,6,0,0,true));
        mvc.perform(get("/api/v1/search/doctors?q=AN&location=South&minFee=0&experience=3&sort=EARLIEST"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.totalElements").value(0));
        verify(service).doctors(argThat(q -> q.q().equals("AN") && q.location().equals("South")
                && q.minFee().signum()==0 && q.experience()==3 && q.sort()==DiscoveryService.Sort.EARLIEST));
    }
}

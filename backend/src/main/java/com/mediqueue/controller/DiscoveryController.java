package com.mediqueue.controller;

import com.mediqueue.dto.PagedResponse;
import com.mediqueue.service.DiscoveryService;
import com.mediqueue.service.DiscoveryService.*;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("local & !beta")
@RequestMapping("/api/v1/search")
@PreAuthorize("hasRole('PATIENT')")
public class DiscoveryController {
    private final DiscoveryService search;

    public DiscoveryController(DiscoveryService search) { this.search = search; }

    @GetMapping("/options")
    public ResponseEntity<Options> options() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(search.options());
    }

    @GetMapping("/doctors")
    public ResponseEntity<PagedResponse<DoctorCard>> doctors(@Valid @ModelAttribute DoctorQuery query) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(search.doctors(query));
    }

    @GetMapping("/hospitals")
    public ResponseEntity<PagedResponse<HospitalCard>> hospitals(@Valid @ModelAttribute HospitalQuery query) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(search.hospitals(query));
    }
}

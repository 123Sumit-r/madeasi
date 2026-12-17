package com.mediqueue.controller;

import com.mediqueue.dto.FeedbackCreateRequest;
import com.mediqueue.dto.FeedbackResponse;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.Feedback;
import com.mediqueue.service.FeedbackService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/feedback")
public class FeedbackController {

    private final FeedbackService feedbackService;

    public FeedbackController(FeedbackService feedbackService) {
        this.feedbackService = feedbackService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #request.patientId())")
    public ResponseEntity<FeedbackResponse> submitFeedback(
            @Valid @RequestBody FeedbackCreateRequest request) {
        Feedback feedback = new Feedback();
        feedback.setRating(request.rating());
        feedback.setWaitTimeRating(request.waitTimeRating());
        feedback.setComments(request.comments());
        if (request.isAnonymous() != null) {
            feedback.setIsAnonymous(request.isAnonymous());
        }

        Feedback saved = feedbackService.submitFeedback(
                feedback,
                request.patientId(),
                request.hospitalId(),
                request.doctorId(),
                request.appointmentId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(FeedbackResponse.from(saved));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessFeedback(authentication, #id)")
    public ResponseEntity<FeedbackResponse> getFeedbackById(@PathVariable Long id) {
        return ResponseEntity.ok(FeedbackResponse.from(feedbackService.getFeedbackById(id)));
    }

    @GetMapping("/appointment/{appointmentId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #appointmentId)")
    public ResponseEntity<FeedbackResponse> getFeedbackByAppointmentId(
            @PathVariable Long appointmentId) {
        return ResponseEntity.ok(
                FeedbackResponse.from(feedbackService.getFeedbackByAppointmentId(appointmentId)));
    }

    @GetMapping("/hospital/{hospitalId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<PagedResponse<FeedbackResponse>> getHospitalFeedback(
            @PathVariable Long hospitalId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Feedback> page = feedbackService.getHospitalFeedback(hospitalId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, FeedbackResponse::from));
    }

    @GetMapping("/doctor/{doctorId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canManageDoctor(authentication, #doctorId)")
    public ResponseEntity<PagedResponse<FeedbackResponse>> getDoctorFeedback(
            @PathVariable Long doctorId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Feedback> page = feedbackService.getDoctorFeedback(doctorId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, FeedbackResponse::from));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #patientId)")
    public ResponseEntity<PagedResponse<FeedbackResponse>> getPatientFeedback(
            @PathVariable Long patientId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Feedback> page = feedbackService.getPatientFeedback(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, FeedbackResponse::from));
    }
}

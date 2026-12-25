package com.mediqueue.controller;

import com.mediqueue.dto.AppointmentCreateRequest;
import com.mediqueue.dto.AppointmentPriorityUpdateRequest;
import com.mediqueue.dto.AppointmentResponse;
import com.mediqueue.dto.AppointmentStatusUpdateRequest;
import com.mediqueue.dto.AppointmentRescheduleRequest;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.service.AppointmentService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/appointments")
public class AppointmentController {
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private com.mediqueue.service.Consultations consultations;

    private final AppointmentService appointmentService;

    public AppointmentController(AppointmentService appointmentService) {
        this.appointmentService = appointmentService;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isPatientOwner(authentication, #request.patientId()) or @authz.isHospitalAdmin(authentication, #request.hospitalId())")
    public ResponseEntity<AppointmentResponse> createAppointment(
            @Valid @RequestBody AppointmentCreateRequest request,
            org.springframework.security.core.Authentication auth) {
        Appointment appointment = new Appointment();
        appointment.setAppointmentDate(request.appointmentDate());
        appointment.setSlotTime(request.slotTime());
        appointment.setTokenNumber(request.tokenNumber());
        if (request.appointmentType() != null) {
            appointment.setAppointmentType(request.appointmentType());
        }
        if (request.isEmergencyPriority() != null) {
            appointment.setIsEmergencyPriority(request.isEmergencyPriority());
        }
        if (request.priorityLevel() != null) {
            appointment.setPriorityLevel(request.priorityLevel());
        }
        appointment.setChiefComplaint(request.chiefComplaint());
        appointment.setEstimatedWaitMins(request.estimatedWaitMins());
        boolean isPatientCaller = auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_PATIENT".equals(a.getAuthority()))
                && auth.getAuthorities().stream().noneMatch(a ->
                        "ROLE_SYSTEM_ADMIN".equals(a.getAuthority()) || "ROLE_HOSPITAL_ADMIN".equals(a.getAuthority()));
        if (isPatientCaller) {
            appointment.setBookingSource(com.mediqueue.entity.enums.BookingSource.ONLINE);
        } else if (request.bookingSource() != null) {
            appointment.setBookingSource(request.bookingSource());
        }
        if (request.visitType() != null) {
            appointment.setVisitType(request.visitType());
        }

        if (consultations!=null) {
            if (!isPatientCaller) throw new com.mediqueue.exception.InvalidOperationException("Register walk-ins at reception.");
            appointment.setTokenNumber(null);
            appointment.setPriorityLevel((short)3);
            appointment.setIsEmergencyPriority(appointment.getAppointmentType()==com.mediqueue.entity.enums.AppointmentType.EMERGENCY_PRIORITY);
            appointment.setVisitType(com.mediqueue.entity.enums.PatientVisitType.EXISTING_PATIENT);
        }
        appointment.setFollowUpId(request.followUpId());
        Appointment saved = appointmentService.createAppointment(
                appointment,
                request.patientId(),
                request.doctorId(),
                request.hospitalId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(AppointmentResponse.from(saved));
    }

    @GetMapping("/availability")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<LocalTime>> getAvailableSlots(
            @RequestParam Long hospitalId,
            @RequestParam Long doctorId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(appointmentService.getAvailableSlots(hospitalId, doctorId, date));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #id)")
    public ResponseEntity<AppointmentResponse> getAppointmentById(@PathVariable Long id) {
        return ResponseEntity.ok(
                AppointmentResponse.from(appointmentService.getAppointmentById(id)));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canReadHistory(authentication, #patientId, 'FULL_HISTORY')")
    public ResponseEntity<PagedResponse<AppointmentResponse>> getPatientAppointments(
            @PathVariable Long patientId,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Appointment> page = appointmentService.getPatientAppointments(patientId, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AppointmentResponse::from));
    }

    @GetMapping("/queue")
    @PreAuthorize("@authz.canReadDoctorQueue(authentication, #doctorId, #hospitalId)")
    public ResponseEntity<List<AppointmentResponse>> getDoctorQueue(
            @RequestParam Long hospitalId,
            @RequestParam Long doctorId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(defaultValue = "true") boolean activeOnly) {
        List<AppointmentResponse> queue = appointmentService
                .getDoctorQueue(hospitalId, doctorId, date, activeOnly)
                .stream()
                .map(AppointmentResponse::from)
                .toList();
        return ResponseEntity.ok(queue);
    }

    @GetMapping("/hospital/{hospitalId}")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.isHospitalAdmin(authentication, #hospitalId)")
    public ResponseEntity<PagedResponse<AppointmentResponse>> getHospitalAppointmentsByDate(
            @PathVariable Long hospitalId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @PageableDefault(size = 20) Pageable pageable) {
        Page<Appointment> page = appointmentService.getHospitalAppointmentsByDate(
                hospitalId, date, pageable);
        return ResponseEntity.ok(PagedResponse.from(page, AppointmentResponse::from));
    }

    @GetMapping("/queue/count")
    @PreAuthorize("@authz.canReadDoctorQueue(authentication, #doctorId, #hospitalId)")
    public ResponseEntity<Map<String, Long>> countDoctorAppointmentsByStatus(
            @RequestParam Long hospitalId,
            @RequestParam Long doctorId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam AppointmentStatus status) {
        long count = appointmentService.countDoctorAppointmentsByStatus(
                hospitalId, doctorId, date, status);
        return ResponseEntity.ok(Map.of("count", count));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canUpdateAppointmentStatus(authentication, #id)")
    public ResponseEntity<AppointmentResponse> updateAppointmentStatus(
            @PathVariable Long id,
            @Valid @RequestBody AppointmentStatusUpdateRequest request) {
        if (consultations!=null)
            throw new com.mediqueue.exception.InvalidOperationException("Use reception or the consultation workspace.");
        Appointment updated = appointmentService.updateAppointmentStatus(id, request.status());
        return ResponseEntity.ok(AppointmentResponse.from(updated));
    }

    @PatchMapping("/{id}/priority")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canUpdateAppointmentStatus(authentication, #id)")
    public ResponseEntity<AppointmentResponse> updateAppointmentPriority(
            @PathVariable Long id,
            @Valid @RequestBody AppointmentPriorityUpdateRequest request) {
        Appointment updated = appointmentService.updateAppointmentPriority(
                id,
                request.emergencyPriority(),
                request.priorityLevel()
        );
        return ResponseEntity.ok(AppointmentResponse.from(updated));
    }

    @PatchMapping("/{id}/cancel")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #id)")
    public ResponseEntity<AppointmentResponse> cancelAppointment(@PathVariable Long id) {
        return ResponseEntity.ok(AppointmentResponse.from(appointmentService.cancelAppointment(id)));
    }

    @PatchMapping("/{id}/reschedule")
    @PreAuthorize("hasRole('SYSTEM_ADMIN') or @authz.canAccessAppointment(authentication, #id)")
    public ResponseEntity<AppointmentResponse> rescheduleAppointment(
            @PathVariable Long id,
            @Valid @RequestBody AppointmentRescheduleRequest request) {
        return ResponseEntity.ok(AppointmentResponse.from(
                appointmentService.rescheduleAppointment(id, request.appointmentDate(), request.slotTime())));
    }
}

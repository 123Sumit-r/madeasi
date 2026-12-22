package com.mediqueue.controller;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.dto.PatientUpdateRequest;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.DoctorCalendar;
import com.mediqueue.service.DoctorService;
import com.mediqueue.service.EmergencyLeaveService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.IntStream;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("local & !beta")
@RequestMapping("/api/v1/doctors")
@Transactional(readOnly = true)
@PreAuthorize("hasRole('DOCTOR')")
public class DoctorProfileController {
    private final DoctorService doctors;
    private final UserRepository users;
    private final DoctorCalendar calendar;
    private final JdbcTemplate db;
    private final EmergencyLeaveService emergency;

    public DoctorProfileController(DoctorService doctors, UserRepository users, DoctorCalendar calendar, JdbcTemplate db,
                                   EmergencyLeaveService emergency) {
        this.emergency = emergency;
        this.doctors = doctors;
        this.users = users;
        this.calendar = calendar;
        this.db = db;
    }

    public record Edit(@Size(max = 2000) @Pattern(regexp = PatientUpdateRequest.NOTES) String biography,
                       @Size(max = 250) @Pattern(regexp = PatientUpdateRequest.NOTES) String languages,
                       @NotNull @DecimalMin("0") @Digits(integer = 8, fraction = 2) BigDecimal consultationFee,
                       @Size(max = 1398130) String photo) {
        @JsonAnySetter public void reject(String name, Object value) {
            throw new IllegalArgumentException("Unexpected profile field");
        }
        @Override public String toString() { return "Doctor profile edit [redacted]"; }
    }

    public record Details(String biography, String languages, byte[] photo) {}
    public record Professional(long id, String fullName, String specialization, String qualification,
                               String medicalLicenseNo, int experienceYears, String hospital, String department,
                               BigDecimal consultationFee, BigDecimal emergencyPriorityFee,
                               List<AppointmentType> types, Details details, String conditions, boolean demo, int duration) {}
    public record CalendarView(DoctorSchedule schedule, List<DoctorCalendar.Day> days, boolean accepting) {}

    private Doctor own(Principal principal) {
        var user = users.findByEmailIgnoreCase(principal.getName())
                .orElseThrow(() -> new AccessDeniedException("Doctor account required"));
        return doctors.getDoctorByUserId(user.getId());
    }

    @GetMapping("/me/queue-paused")
    public boolean paused(Principal principal) {
        return calendar.queuePaused(own(principal).getId(), LocalDate.now(DoctorSchedule.ZONE));
    }

    @PutMapping("/me/queue-paused")
    @Transactional
    public void pause(Principal principal, @RequestParam boolean paused) {
        calendar.pauseQueue(own(principal).getId(), paused);
    }

    @GetMapping("/me/emergency-leave")
    public List<EmergencyLeaveService.Leave> leaves(Principal principal) {
        return emergency.active(own(principal).getId());
    }

    @PostMapping("/me/emergency-leave/preview")
    public List<EmergencyLeaveService.Visit> preview(Principal principal,
            @RequestBody @Valid EmergencyLeaveService.Request request) {
        return emergency.preview(own(principal), request);
    }

    @PostMapping("/me/emergency-leave")
    @Transactional
    public List<EmergencyLeaveService.Leave> confirm(Principal principal,
            @RequestBody @Valid EmergencyLeaveService.Request request) {
        var doctor = own(principal);
        emergency.confirm(doctor, request);
        return emergency.active(doctor.getId());
    }

    @PostMapping("/me/emergency-leave/{id}/withdraw")
    @Transactional
    public List<EmergencyLeaveService.Leave> withdraw(Principal principal, @PathVariable long id) {
        var doctor = own(principal);
        emergency.withdraw(doctor, id);
        return emergency.active(doctor.getId());
    }

    private ResponseEntity<Professional> profile(Doctor doctor) {
        record PublicInfo(Details details, String conditions, boolean demo) {}
        var info = db.queryForObject("""
                select p.biography,p.languages,p.photo_jpeg,d.conditions_treated,d.is_demo
                from doctors d left join doctor_profile_details p on p.doctor_id=d.id where d.id=?
                """, (rs, i) -> new PublicInfo(new Details(rs.getString(1), rs.getString(2), rs.getBytes(3)),
                        rs.getString(4),rs.getBoolean(5)), doctor.getId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Professional(
                doctor.getId(), doctor.getFullName(), doctor.getSpecialization(), doctor.getQualification(),
                doctor.getMedicalLicenseNo(), doctor.getExperienceYears(), doctor.getHospital().getName(),
                doctor.getDepartment(), doctor.getConsultationFee(), doctor.getEmergencyPriorityFee(),
                calendar.read(doctor.getId()).types(), info.details(), info.conditions(), info.demo(),doctor.getAvgConsultationMins()));
    }

    @GetMapping("/{id}/profile")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<Professional> patientView(@PathVariable Long id) {
        calendar.requireListed(id);
        return profile(doctors.getDoctorById(id));
    }

    @GetMapping("/hospital/{hospitalId}/calendar")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<DoctorCalendar.PatientCalendar> patientCalendar(
            @PathVariable long hospitalId, @RequestParam(required = false) Long doctorId,
            @RequestParam(required = false) LocalDate date) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(calendar.patientCalendar(hospitalId, doctorId, date));
    }

    @GetMapping("/me/profile")
    public ResponseEntity<Professional> get(Principal principal) {
        return profile(own(principal));
    }

    @PutMapping("/me/profile")
    @Transactional
    public ResponseEntity<Professional> save(Principal principal, @Valid @RequestBody Edit edit) {
        var doctor = own(principal);
        byte[] image = edit.photo() == null || edit.photo().isEmpty() ? null : ProfilePhoto.jpeg(edit.photo());
        doctor.setConsultationFee(edit.consultationFee());
        db.update("""
                insert into doctor_profile_details(doctor_id, biography, languages, photo_jpeg) values (?, ?, ?, ?)
                on conflict (doctor_id) do update set biography = excluded.biography, languages = excluded.languages,
                photo_jpeg = case when ? then excluded.photo_jpeg else doctor_profile_details.photo_jpeg end
                """, doctor.getId(), edit.biography(), edit.languages(), image, edit.photo() != null);
        return profile(doctor);
    }

    @GetMapping("/me/calendar")
    public CalendarView calendar(Principal principal, @RequestParam LocalDate start, @RequestParam int days) {
        if (days != 1 && days != 7) throw new InvalidOperationException("Choose day or week view.");
        var doctor = own(principal);
        var schedule = calendar.read(doctor.getId());
        return new CalendarView(schedule, IntStream.range(0, days)
                .mapToObj(i -> calendar.day(doctor, schedule, start.plusDays(i))).toList(), doctor.getIsAvailable());
    }

    @PutMapping("/me/schedule")
    @Transactional
    public DoctorSchedule saveSchedule(Principal principal, @RequestBody @Valid DoctorSchedule schedule) {
        return calendar.save(own(principal).getId(), schedule);
    }
}

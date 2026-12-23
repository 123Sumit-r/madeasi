package com.mediqueue.controller;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mediqueue.dto.PatientResponse;
import com.mediqueue.dto.PatientUpdateRequest;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.service.PatientService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.LocalDate;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import static com.mediqueue.dto.PatientUpdateRequest.*;

@RestController
@Profile("local & !beta")
@RequestMapping("/api/v1/patients/me/profile")
@PreAuthorize("hasRole('PATIENT')")
public class PatientProfileController {
    private final UserRepository users;
    private final PatientService patients;
    private final JdbcTemplate db;

    public PatientProfileController(UserRepository users, PatientService patients, JdbcTemplate db) {
        this.users = users;
        this.patients = patients;
        this.db = db;
    }

    public record Edit(@NotNull @Valid PatientUpdateRequest details,
                       @NotNull @PastOrPresent LocalDate dateOfBirth, @NotNull Gender gender,
                       @NotBlank @Pattern(regexp = PHONE) String phone,
                       @Size(max = 80) @Pattern(regexp = "(?:|" + NAME + ")") String emergencyRelationship,
                       @Size(max = 2000) @Pattern(regexp = NOTES) String currentMedications,
                       @Size(max = 2000) @Pattern(regexp = NOTES) String previousSurgeries,
                       @Size(max = 2000) @Pattern(regexp = NOTES) String familyHistory,
                       @Size(max = 1398130) String photo) {
        @JsonAnySetter public void reject(String name, Object value) {
            throw new IllegalArgumentException("Unexpected profile field");
        }
        @Override public String toString() { return "Profile edit [redacted]"; }
    }

    public record View(PatientResponse patient, String email, String phone, String emergencyRelationship,
                       String currentMedications, byte[] photo, String previousSurgeries, String familyHistory) {
        @Override public String toString() { return "Patient profile [redacted]"; }
    }

    private Patient ownPatient(Principal principal) {
        var user = users.findByEmailIgnoreCase(principal.getName())
                .orElseThrow(() -> new AccessDeniedException("Patient account required"));
        return patients.getPatientByUserId(user.getId());
    }

    private ResponseEntity<View> view(Patient patient) {
        var user = patient.getUser();
        var core = PatientResponse.from(patient);
        var details = db.query("""
                select emergency_relationship, current_medications, photo_jpeg, previous_surgeries, family_history
                from patient_profile_details where patient_id = ?
                """, (rs, row) -> new View(core, user.getEmail(), user.getPhone(),
                        rs.getString(1), rs.getString(2), rs.getBytes(3), rs.getString(4), rs.getString(5)), patient.getId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(details.isEmpty()
                ? new View(core, user.getEmail(), user.getPhone(), null, null, null, null, null) : details.getFirst());
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<View> get(Principal principal) {
        return view(ownPatient(principal));
    }

    @PutMapping
    @Transactional
    public ResponseEntity<View> save(Principal principal, @Valid @RequestBody Edit edit) {
        var patient = ownPatient(principal);
        var user = patient.getUser();
        if (edit.details().fullName() == null || edit.details().fullName().isBlank()) {
            throw new InvalidOperationException("Enter your full name.");
        }
        if (!user.getPhone().equals(edit.phone()) && users.existsByPhone(edit.phone())) {
            throw new DuplicateResourceException("This phone number is unavailable.");
        }
        // Omitted photo retains the stored version. An empty string explicitly removes it.
        byte[] image = edit.photo() == null || edit.photo().isEmpty() ? null : ProfilePhoto.jpeg(edit.photo());
        user.setPhone(edit.phone());
        patient.setDateOfBirth(edit.dateOfBirth());
        patient.setGender(edit.gender());
        patients.updatePatientProfile(patient.getId(), edit.details().toPatient());
        db.update("""
                insert into patient_profile_details(patient_id, emergency_relationship, current_medications, photo_jpeg,
                                                    previous_surgeries, family_history)
                values (?, ?, ?, ?, ?, ?)
                on conflict (patient_id) do update set
                    emergency_relationship = excluded.emergency_relationship,
                    current_medications = excluded.current_medications,
                    previous_surgeries = coalesce(excluded.previous_surgeries,patient_profile_details.previous_surgeries),
                    family_history = coalesce(excluded.family_history,patient_profile_details.family_history),
                    photo_jpeg = case when ? then excluded.photo_jpeg else patient_profile_details.photo_jpeg end
                """, patient.getId(), edit.emergencyRelationship(), edit.currentMedications(), image,
                edit.previousSurgeries(), edit.familyHistory(), edit.photo() != null);
        return view(patient);
    }
}

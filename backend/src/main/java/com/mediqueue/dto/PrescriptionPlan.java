package com.mediqueue.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.*;
import static com.mediqueue.dto.ClinicalNote.TEXT;

public record PrescriptionPlan(
        @NotNull @Size(max=30) List<@NotNull @Valid Medicine> medicines,
        @Size(max=2000) @Pattern(regexp=TEXT) String diagnosis,
        @Size(max=2000) @Pattern(regexp=TEXT) String advice,
        LocalDate followUpDate,
        @Size(max=1000) @Pattern(regexp=TEXT) String laboratory,
        @Size(max=1000) @Pattern(regexp=TEXT) String diagnostics,
        @Size(max=1000) @Pattern(regexp=TEXT) String lifestyle,
        @Size(max=1000) @Pattern(regexp=TEXT) String precautions,
        @Size(max=1000) @Pattern(regexp=TEXT) String instructions) {

    public record Medicine(
            @Size(max=150) @Pattern(regexp=TEXT) String name,
            @Size(max=80) @Pattern(regexp=TEXT) String strength,
            @Size(max=60) @Pattern(regexp=TEXT) String form,
            @Size(max=100) @Pattern(regexp=TEXT) String dose,
            @Size(max=100) @Pattern(regexp=TEXT) String frequency,
            @Size(max=100) @Pattern(regexp=TEXT) String morning,
            @Size(max=100) @Pattern(regexp=TEXT) String afternoon,
            @Size(max=100) @Pattern(regexp=TEXT) String evening,
            @Min(1) @Max(999) Integer duration,
            @Pattern(regexp="hours|days|weeks|months") String unit,
            @Pattern(regexp="Before food|After food|With food|Not applicable") String food,
            @Size(max=500) @Pattern(regexp=TEXT) String instructions) {
        @JsonAnySetter public void reject(String key,Object value) { throw new IllegalArgumentException(); }
        @Override public String toString() { return "Medicine [redacted]"; }
    }

    @JsonAnySetter public void reject(String key,Object value) { throw new IllegalArgumentException(); }
    @Override public String toString() { return "Prescription [redacted]"; }

    public PrescriptionPlan forIssue(LocalDate today) {
        if (diagnosis==null || diagnosis.isBlank())
            throw new InvalidOperationException("Review the prescription diagnosis.");
        if (followUpDate!=null && (followUpDate.isBefore(today) || followUpDate.isAfter(today.plusYears(100))))
            throw new InvalidOperationException("Check the prescription follow-up date.");
        for (var m:medicines)
            if (m.duration==null || m.unit==null ||
                    Arrays.asList(m.name,m.strength,m.form,m.dose,m.frequency).stream().anyMatch(s->s==null || s.isBlank()))
                throw new InvalidOperationException("Complete medicine name, strength, form, dose, frequency and duration.");
        if (medicines.isEmpty() && Arrays.asList(instructions,advice,laboratory,diagnostics,lifestyle,precautions)
                .stream().allMatch(s->s==null || s.isBlank()))
            throw new InvalidOperationException("Enter instructions or remove the empty prescription.");
        return this;
    }

    public PrescriptionPlan withConsultation(ClinicalNote note) {
        return new PrescriptionPlan(medicines,diagnosis==null?note.diagnosis():diagnosis,
                advice==null?note.advice():advice,followUpDate==null?note.followUpDate():followUpDate,
                laboratory,diagnostics,lifestyle,precautions,instructions);
    }
}

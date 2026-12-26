package com.mediqueue.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

public record ClinicalNote(
        @Size(max=2000) @Pattern(regexp=TEXT) String complaint,
        @Size(max=2000) @Pattern(regexp=TEXT) String symptoms,
        @Size(max=2000) @Pattern(regexp=TEXT) String observations,
        @Min(1) @Max(400) Integer systolic,
        @Min(1) @Max(400) Integer diastolic,
        @DecimalMin("10") @DecimalMax("60") @Digits(integer=2,fraction=1) BigDecimal temperature,
        @Min(1) @Max(500) Integer pulse,
        @DecimalMin("0.01") @DecimalMax("1000") @Digits(integer=4,fraction=2) BigDecimal weight,
        @Size(max=2000) @Pattern(regexp=TEXT) String assessment,
        @Size(max=2000) @Pattern(regexp=TEXT) String diagnosis,
        @Size(max=2000) @Pattern(regexp=TEXT) String treatment,
        @Size(max=2000) @Pattern(regexp=TEXT) String advice,
        @Size(max=2000) @Pattern(regexp=TEXT) String followUp,
        LocalDate followUpDate,
        @Size(max=2000) @Pattern(regexp=TEXT) String patientNotes,
        @Size(max=2000) @Pattern(regexp=TEXT) String privateNotes,
        @jakarta.validation.Valid PrescriptionPlan prescription,
        Boolean followUpRequired,
        @Min(1) @Max(3650) Integer followUpDays,
        @Size(max=500) @Pattern(regexp=TEXT) String followUpReason,
        @jakarta.validation.Valid Diagnostics diagnostics,
        @Size(max=2000) @Pattern(regexp=TEXT) String interpretation) {

    public record Diagnostics(
            @NotEmpty @Size(max=40) List<@NotNull @Positive Long> tests,
            @NotBlank @Size(max=1000) String reason,
            @NotNull @Pattern(regexp="ROUTINE|URGENT") String priority,
            @Size(max=1000) String instructions,
            @Size(max=40) List<@NotNull @Positive Long> required,
            @Size(max=500) String reviewReason, @Size(max=1000) String reviewInstructions,
            @Min(1) @Max(3650) Integer intervalDays, LocalDate deadline) {
        public boolean reportBased() { return required!=null && !required.isEmpty(); }
        @Override public String toString() { return "Diagnostics [redacted]"; }
    }

    public ClinicalNote(String complaint,String symptoms,String observations,Integer systolic,Integer diastolic,
            BigDecimal temperature,Integer pulse,BigDecimal weight,String assessment,String diagnosis,
            String treatment,String advice,String followUp,LocalDate followUpDate,String patientNotes,
            String privateNotes,PrescriptionPlan prescription,Boolean followUpRequired,Integer followUpDays,String followUpReason) {
        this(complaint,symptoms,observations,systolic,diastolic,temperature,pulse,weight,assessment,diagnosis,
                treatment,advice,followUp,followUpDate,patientNotes,privateNotes,prescription,followUpRequired,
                followUpDays,followUpReason,null,null);
    }

    public ClinicalNote(
            String complaint, String symptoms, String observations,
            Integer systolic, Integer diastolic, BigDecimal temperature, Integer pulse, BigDecimal weight,
            String assessment, String diagnosis, String treatment, String advice, String followUp,
            LocalDate followUpDate, String patientNotes, String privateNotes, PrescriptionPlan prescription) {
        this(complaint, symptoms, observations, systolic, diastolic, temperature, pulse, weight,
                assessment, diagnosis, treatment, advice, followUp, followUpDate, patientNotes, privateNotes,
                prescription, null, null, null);
    }

    public static final String TEXT="[^<>\\p{Cc}&&[^\\n\\r\\t]]*";
    @JsonAnySetter public void reject(String field,Object value) { throw new IllegalArgumentException("Unknown field"); }
    @Override public String toString() { return "Clinical note [redacted]"; }

    public void validate(boolean completing,LocalDate today) {
        if ((systolic==null)!=(diastolic==null) || systolic!=null && systolic<=diastolic)
            throw new InvalidOperationException("Provide both pressure readings with systolic above diastolic.");
        LocalDate effectiveFollowUpDate = resolveFollowUpDate(today);
        if (effectiveFollowUpDate!=null && (effectiveFollowUpDate.isBefore(today) || effectiveFollowUpDate.isAfter(today.plusYears(100))))
            throw new InvalidOperationException("Check the follow-up date.");
        if (Boolean.TRUE.equals(followUpRequired) && effectiveFollowUpDate == null)
            throw new InvalidOperationException("Provide a follow-up date or number of days when follow-up is required.");
        if (diagnostics!=null) {
            var tests=new HashSet<>(diagnostics.tests());
            if (tests.size()!=diagnostics.tests().size()) throw new InvalidOperationException("Remove duplicate tests.");
            if (diagnostics.reportBased() && (effectiveFollowUpDate!=null || Boolean.TRUE.equals(followUpRequired)
                    || !tests.containsAll(diagnostics.required()) || new HashSet<>(diagnostics.required()).size()!=diagnostics.required().size()
                    || diagnostics.reviewReason()==null || diagnostics.reviewReason().isBlank()
                    || diagnostics.deadline()!=null && diagnostics.deadline().isBefore(today)))
                throw new InvalidOperationException("Check required reports, follow-up reason and deadline.");
        }
        if (completing && Arrays.asList(complaint,diagnosis,treatment).stream().anyMatch(s->s==null || s.isBlank()))
            throw new InvalidOperationException("Enter the chief complaint, diagnosis and treatment summary.");
    }

    public LocalDate resolveFollowUpDate(LocalDate today) {
        if (Boolean.FALSE.equals(followUpRequired)) return null;
        if (followUpDate != null) return followUpDate;
        if (followUpDays != null && today != null) return today.plusDays(followUpDays);
        return null;
    }

    public String resolveFollowUpReason() {
        if (Boolean.FALSE.equals(followUpRequired)) return null;
        if (followUpReason != null && !followUpReason.isBlank()) return followUpReason.trim();
        if (followUp != null && !followUp.isBlank()) return followUp.trim();
        return null;
    }

    public Map<String,Object> vitals() {
        var result=new LinkedHashMap<String,Object>();
        if (systolic!=null) { result.put("systolic",systolic); result.put("diastolic",diastolic); }
        if (temperature!=null) result.put("temperature",temperature);
        if (pulse!=null) result.put("pulse",pulse);
        if (weight!=null) result.put("weight",weight);
        return result;
    }

    // Only additional patient-visible fields. Core clinical fields live on HealthRecord.
    public Map<String,String> summary() {
        var result=new LinkedHashMap<String,String>();
        result.put("complaint",complaint);
        result.put("observations",observations);
        result.put("assessment",assessment);
        result.put("treatment",treatment);
        if (interpretation!=null) result.put("interpretation",interpretation);
        result.put("advice",advice);
        result.put("followUp",followUp);
        result.put("patientNotes",patientNotes);
        return result;
    }
}

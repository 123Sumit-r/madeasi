package com.mediqueue.dto;

import com.mediqueue.entity.enums.BloodGroup;
import com.mediqueue.entity.Patient;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record PatientUpdateRequest(
        @Size(max = 150)
        @Pattern(regexp = NAME)
        String fullName,

        BloodGroup bloodGroup,

        @Size(max = 150)
        @Pattern(regexp = "(?:|" + NAME + ")")
        String emergencyContactName,

        @Size(max = 20)
        @Pattern(regexp = "(?:|" + PHONE + ")")
        String emergencyContactPhone,

        @Size(max = 500) @Pattern(regexp = NOTES) String address,
        @Size(max = 2000) @Pattern(regexp = NOTES) String allergiesSummary,
        @Size(max = 2000) @Pattern(regexp = NOTES) String chronicConditions
) {
    public static final String NAME = "(?=.*\\p{L})[\\p{L}\\p{M}\\p{Zs}.'’\\-]+";
    public static final String PHONE = "\\+?[0-9]{7,15}";
    public static final String NOTES = "[^\\p{Cc}&&[^\\n\\r\\t]]*";

    public Patient toPatient() {
        Patient details = new Patient();
        details.setFullName(fullName);
        details.setBloodGroup(bloodGroup);
        details.setEmergencyContactName(emergencyContactName);
        details.setEmergencyContactPhone(emergencyContactPhone);
        details.setAddress(address);
        details.setAllergiesSummary(allergiesSummary);
        details.setChronicConditions(chronicConditions);
        return details;
    }

    @Override public String toString() { return "PatientUpdateRequest[redacted]"; }
}

package com.mediqueue.dto;

/** Preliminary routing guidance only; it is never a diagnosis or prescription. */
public record AiTriageAssessmentResponse(
        AiTriageResponse triage,
        String guidanceSummary,
        String redFlagWarning,
        boolean aiServiceAvailable,
        boolean fallbackUsed,
        String disclaimer
) {
    public static final String DISCLAIMER = "Preliminary AI triage guidance only — not a medical diagnosis and not a prescription. "
            + "A qualified clinician must assess symptoms. Seek emergency care immediately if symptoms worsen.";
}

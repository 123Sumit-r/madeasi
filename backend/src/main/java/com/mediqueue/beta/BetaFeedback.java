package com.mediqueue.beta;

import java.time.OffsetDateTime;

// JDBC entity scoped to the beta schema. Hibernate must not require this table on V1.
public record BetaFeedback(long id, long authorId, String alias, Category category,
        int overall, int design, int usability, int performance, int mobile,
        String description, String suggestion, Status status,
        OffsetDateTime createdAt, OffsetDateTime updatedAt) {
    public enum Category { UI_UX, PERFORMANCE, AUTHENTICATION, APPOINTMENT_BOOKING,
        HOSPITAL_DISCOVERY, DOCTOR_DISCOVERY, AI_TRIAGE, MOBILE_RESPONSIVENESS, OTHER }
    public enum Status { NEW, UNDER_REVIEW, IN_PROGRESS, RESOLVED, CLOSED }
}

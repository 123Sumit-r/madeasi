package com.mediqueue.beta;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public record FeedbackResponse(long id, String alias, BetaFeedback.Category category, int overall,
        int design, int usability, int performance, int mobile, String description, String suggestion,
        BetaFeedback.Status status, OffsetDateTime createdAt, OffsetDateTime updatedAt) {
    static FeedbackResponse from(BetaFeedback row) {
        return new FeedbackResponse(row.id(), row.alias(), row.category(), row.overall(), row.design(),
                row.usability(), row.performance(), row.mobile(), row.description(), row.suggestion(),
                row.status(), row.createdAt(), row.updatedAt());
    }
    public record Inbox(long total, long openBugs, long resolved, Map<String, Double> averages,
                       Map<String, Long> categories, List<FeedbackResponse> items) {}
}

package com.mediqueue.beta;

import jakarta.validation.constraints.*;

public record FeedbackRequest(
        @Size(max=32) @Pattern(regexp="[A-Za-z0-9_ ]*") String alias,
        @NotNull BetaFeedback.Category category,
        @NotNull @Min(1) @Max(5) Integer overall,
        @NotNull @Min(1) @Max(5) Integer design,
        @NotNull @Min(1) @Max(5) Integer usability,
        @NotNull @Min(1) @Max(5) Integer performance,
        @NotNull @Min(1) @Max(5) Integer mobile,
        @Size(max=1000) String description,
        @Size(max=1000) String suggestion) {
    public FeedbackRequest {
        alias = clean(alias);
        description = clean(description);
        suggestion = clean(suggestion);
    }
    private static String clean(String value) {
        return value == null ? "" : value.strip();
    }
    public record Change(@NotNull BetaFeedback.Status status) {}
}

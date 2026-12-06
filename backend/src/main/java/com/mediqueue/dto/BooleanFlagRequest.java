package com.mediqueue.dto;

import jakarta.validation.constraints.NotNull;

public record BooleanFlagRequest(
        @NotNull(message = "Status value is required")
        Boolean value
) {
}

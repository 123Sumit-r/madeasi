package com.mediqueue.dto;

import com.mediqueue.entity.enums.TriageUrgency;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record AiTriageCreateRequest(
        @NotNull(message = "Patient ID is required")
        Long patientId,

        Long appointmentId,

        @NotBlank(message = "Symptoms input is required")
        String symptomsInput,

        @NotNull(message = "Predicted urgency is required")
        TriageUrgency predictedUrgency,

        @NotBlank(message = "Recommended department is required")
        @Size(max = 120)
        String recommendedDepartment,

        @Min(value = 0, message = "Estimated wait minutes cannot be negative")
        Integer estimatedWaitMins,

        @DecimalMin(value = "0.0000", message = "Confidence score must be between 0 and 1")
        @DecimalMax(value = "1.0000", message = "Confidence score must be between 0 and 1")
        BigDecimal confidenceScore,

        @Size(max = 50)
        String modelVersion
) {
}

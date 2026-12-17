package com.mediqueue.service;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.mediqueue.dto.AiTriageAssessmentRequest;
import com.mediqueue.entity.enums.TriageUrgency;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Minimal, timeout-bound client for the internal FastAPI triage service. */
@Component
public class AiServiceClient {

    private final RestClient restClient;

    public AiServiceClient(
            @Value("${ai.service.url}") String serviceUrl,
            @Value("${ai.service.connect-timeout-ms}") int connectTimeoutMs,
            @Value("${ai.service.read-timeout-ms}") int readTimeoutMs) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        factory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        this.restClient = RestClient.builder().baseUrl(serviceUrl).requestFactory(factory).build();
    }

    public AiServiceResult assess(AiTriageAssessmentRequest request) {
        try {
            AiServiceResult response = restClient.post()
                    .uri("/api/v1/triage/assess")
                    .body(new AiServiceRequest(
                            request.symptoms(), request.ageGroup(), request.durationDays(),
                            request.severitySelfRating(), request.existingQueueCount(),
                            request.avgConsultationMins()))
                    .retrieve()
                    .body(AiServiceResult.class);
            if (response == null) {
                throw new AiServiceUnavailableException("AI service returned an empty response");
            }
            return response;
        } catch (RestClientException ex) {
            throw new AiServiceUnavailableException("AI triage service is unavailable", ex);
        }
    }

    // Omitted queue values use FastAPI's defaults. Explicit nulls fail validation.
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private record AiServiceRequest(
            String symptoms, String age_group, Integer duration_days, Integer severity_self_rating,
            Integer existing_queue_count, Integer avg_consultation_mins) {
    }

    public record AiServiceResult(
            TriageUrgency predicted_urgency, String recommended_department, Integer estimated_wait_mins,
            java.math.BigDecimal confidence_score, String guidance_summary, String red_flag_warning,
            String model_version, Boolean is_medical_diagnosis, String disclaimer) {
    }

    public static class AiServiceUnavailableException extends RuntimeException {
        public AiServiceUnavailableException(String message) { super(message); }
        public AiServiceUnavailableException(String message, Throwable cause) { super(message, cause); }
    }
}

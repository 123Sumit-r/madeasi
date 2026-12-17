package com.mediqueue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.mediqueue.dto.AiTriageAssessmentRequest;
import com.mediqueue.dto.AiTriageAssessmentResponse;
import com.mediqueue.entity.AiTriageLog;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.TriageUrgency;
import com.mediqueue.repository.AiTriageLogRepository;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.impl.AiTriageServiceImpl;
import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataAccessResourceFailureException;

@ExtendWith(MockitoExtension.class)
class AiTriageServiceAndClientTest {

    @Mock private AiTriageLogRepository aiTriageLogRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private AppointmentRepository appointmentRepository;

    private HttpServer server;

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
        }
    }

    private HttpServer startMockAiServer(int statusCode, String jsonBody, long delayMs, AtomicReference<String> capturedRequest)
            throws Exception {
        HttpServer httpServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        httpServer.createContext("/api/v1/triage/assess", exchange -> {
            byte[] reqBytes = exchange.getRequestBody().readAllBytes();
            if (capturedRequest != null) {
                capturedRequest.set(new String(reqBytes, StandardCharsets.UTF_8));
            }
            if (delayMs > 0) {
                try {
                    Thread.sleep(delayMs);
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] responseBytes = jsonBody.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(statusCode, responseBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(responseBytes);
            }
        });
        httpServer.start();
        this.server = httpServer;
        return httpServer;
    }

    private Patient samplePatient() {
        Patient patient = new Patient();
        patient.setId(3L);
        return patient;
    }

    @Test
    void normalAiRequestSendsAnonymizedPayloadAndPersistsLog() throws Exception {
        AtomicReference<String> capturedBody = new AtomicReference<>();
        String aiResponseJson = """
                {
                  "predicted_urgency": "HIGH",
                  "recommended_department": "Cardiology",
                  "estimated_wait_mins": 12,
                  "confidence_score": 0.9100,
                  "guidance_summary": "Prioritized Cardiology evaluation recommended.",
                  "red_flag_warning": "Seek emergency care if chest pain worsens.",
                  "model_version": "madeasi-triage-rules-v1",
                  "is_medical_diagnosis": false,
                  "disclaimer": "Preliminary AI triage guidance only — not a medical diagnosis and not a prescription."
                }
                """;
        HttpServer mockServer = startMockAiServer(200, aiResponseJson, 0, capturedBody);
        String url = "http://127.0.0.1:" + mockServer.getAddress().getPort();

        AiServiceClient client = new AiServiceClient(url, 1500, 3000);
        AiTriageServiceImpl service = new AiTriageServiceImpl(
                aiTriageLogRepository, patientRepository, appointmentRepository, client);

        when(patientRepository.findById(3L)).thenReturn(Optional.of(samplePatient()));
        when(aiTriageLogRepository.save(any(AiTriageLog.class))).thenAnswer(inv -> {
            AiTriageLog saved = inv.getArgument(0);
            saved.setId(77L);
            return saved;
        });

        AiTriageAssessmentResponse result = service.assessAndSave(new AiTriageAssessmentRequest(
                3L, null, "Chest tightness and shortness of breath", "ADULT", 1, 4, 3, 10));

        assertThat(result.aiServiceAvailable()).isTrue();
        assertThat(result.fallbackUsed()).isFalse();
        assertThat(result.triage().id()).isEqualTo(77L);
        assertThat(result.triage().predictedUrgency()).isEqualTo(TriageUrgency.HIGH);
        assertThat(result.triage().recommendedDepartment()).isEqualTo("Cardiology");
        assertThat(result.disclaimer()).contains("not a medical diagnosis");

        // Ensure patient identifiers / PII are never transmitted to FastAPI
        assertThat(capturedBody.get()).doesNotContain("patientId");
        assertThat(capturedBody.get()).doesNotContain("madeasiHealthId");
        assertThat(capturedBody.get()).contains("Chest tightness and shortness of breath");
    }

    @Test
    void patientFormOmitsUnsetQueueFieldsAndKeepsZeroDuration() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        HttpServer mock = startMockAiServer(200, "{\"predicted_urgency\":\"LOW\"}", 0, body);
        AiServiceClient client = new AiServiceClient(
                "http://127.0.0.1:" + mock.getAddress().getPort(), 1500, 3000);
        client.assess(new AiTriageAssessmentRequest(
                3L, null, "Synthetic symptoms", "ADULT", 0, 2, null, null));
        assertThat(body.get()).doesNotContain("existing_queue_count", "avg_consultation_mins")
                .contains("\"duration_days\":0");
    }

    @Test
    void timeoutFallsBackSafelyAndPersistsFallbackLog() throws Exception {
        HttpServer slowServer = startMockAiServer(200, "{\"predicted_urgency\":\"LOW\"}", 250, null);
        String url = "http://127.0.0.1:" + slowServer.getAddress().getPort();

        AiServiceClient client = new AiServiceClient(url, 500, 50);
        AiTriageServiceImpl service = new AiTriageServiceImpl(
                aiTriageLogRepository, patientRepository, appointmentRepository, client);

        when(patientRepository.findById(3L)).thenReturn(Optional.of(samplePatient()));
        when(aiTriageLogRepository.save(any(AiTriageLog.class))).thenAnswer(inv -> inv.getArgument(0));

        AiTriageAssessmentResponse result = service.assessAndSave(new AiTriageAssessmentRequest(
                3L, null, "Persistent cough", "ADULT", 2, 3, 2, 10));

        assertThat(result.aiServiceAvailable()).isFalse();
        assertThat(result.fallbackUsed()).isTrue();
        assertThat(result.triage().modelVersion()).isEqualTo("fallback-ai-unavailable");
    }

    @Test
    void invalidAiResponseFallsBackSafely() throws Exception {
        HttpServer badServer = startMockAiServer(200, "{\"unexpected\": true}", 0, null);
        String url = "http://127.0.0.1:" + badServer.getAddress().getPort();

        AiServiceClient client = new AiServiceClient(url, 500, 500);
        AiTriageServiceImpl service = new AiTriageServiceImpl(
                aiTriageLogRepository, patientRepository, appointmentRepository, client);

        when(patientRepository.findById(3L)).thenReturn(Optional.of(samplePatient()));
        when(aiTriageLogRepository.save(any(AiTriageLog.class))).thenAnswer(inv -> inv.getArgument(0));

        AiTriageAssessmentResponse result = service.assessAndSave(new AiTriageAssessmentRequest(
                3L, null, "Mild fever", "ADULT", 1, 2, 0, 10));

        assertThat(result.aiServiceAvailable()).isFalse();
        assertThat(result.fallbackUsed()).isTrue();
        assertThat(result.triage().predictedUrgency()).isEqualTo(TriageUrgency.MODERATE);
    }

    @Test
    void databaseLoggingFailurePropagatesWithoutFakingSuccess() throws Exception {
        String aiResponseJson = """
                {
                  "predicted_urgency": "LOW",
                  "recommended_department": "General Medicine",
                  "estimated_wait_mins": 10,
                  "confidence_score": 0.7400,
                  "guidance_summary": "Routine OPD evaluation suggested.",
                  "model_version": "madeasi-triage-rules-v1",
                  "is_medical_diagnosis": false,
                  "disclaimer": "Preliminary guidance only."
                }
                """;
        HttpServer mockServer = startMockAiServer(200, aiResponseJson, 0, null);
        String url = "http://127.0.0.1:" + mockServer.getAddress().getPort();

        AiServiceClient client = new AiServiceClient(url, 500, 1000);
        AiTriageServiceImpl service = new AiTriageServiceImpl(
                aiTriageLogRepository, patientRepository, appointmentRepository, client);

        when(patientRepository.findById(3L)).thenReturn(Optional.of(samplePatient()));
        when(aiTriageLogRepository.save(any(AiTriageLog.class)))
                .thenThrow(new DataAccessResourceFailureException("Simulated DB write failure"));

        assertThatThrownBy(() -> service.assessAndSave(new AiTriageAssessmentRequest(
                3L, null, "Routine checkup", "ADULT", 1, 1, 0, 10)))
                .isInstanceOf(DataAccessResourceFailureException.class);
    }
}

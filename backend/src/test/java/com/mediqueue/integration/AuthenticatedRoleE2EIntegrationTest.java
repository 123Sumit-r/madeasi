package com.mediqueue.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.UserRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Exercises real HTTP authentication and an authorized workflow for every shipped dashboard role. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AuthenticatedRoleE2EIntegrationTest {

    private static final String PASSWORD = UUID.randomUUID().toString();

    @LocalServerPort private int port;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private UserRepository userRepository;
    @Autowired private PatientRepository patientRepository;
    @Autowired private DoctorRepository doctorRepository;
    @Autowired private HospitalRepository hospitalRepository;

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final List<Long> userIds = new ArrayList<>();
    private Long patientId;
    private Long doctorId;
    private Long hospitalId;

    @AfterEach
    void cleanUp() {
        if (doctorId != null) doctorRepository.deleteById(doctorId);
        if (patientId != null) patientRepository.deleteById(patientId);
        if (hospitalId != null) hospitalRepository.deleteById(hospitalId);
        userIds.forEach(userRepository::deleteById);
        userRepository.flush();
    }

    @Test
    void patientDoctorHospitalAdminAndSystemAdminAuthenticateAndCompleteAuthorizedFlows() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        User systemAdmin = new User();
        systemAdmin.setEmail("system-admin." + suffix + "@example.test");
        systemAdmin.setPhone("+9199" + suffix.replaceAll("[a-f]", "9"));
        systemAdmin.setPasswordHash(passwordEncoder.encode(PASSWORD));
        systemAdmin.setRole(UserRole.SYSTEM_ADMIN);
        systemAdmin.setIsActive(true);
        systemAdmin.setIsVerified(true);
        systemAdmin = userRepository.saveAndFlush(systemAdmin);
        userIds.add(systemAdmin.getId());

        JsonNode systemAdminAuth = login(systemAdmin.getEmail());
        String systemAdminToken = systemAdminAuth.path("accessToken").asText();
        assertAuthenticatedAs(systemAdminToken, "SYSTEM_ADMIN");

        JsonNode patientAuth = register("patient", suffix, UserRole.PATIENT);
        String patientToken = patientAuth.path("accessToken").asText();
        long patientUserId = patientAuth.at("/user/id").asLong();
        assertAuthenticatedAs(patientToken, "PATIENT");
        HttpJsonResponse patient = post("/api/v1/patients", patientToken, """
                {"userId":%d,"madeasiHealthId":"E2E-PAT-%s","fullName":"E2E Patient",
                 "dateOfBirth":"1990-01-01","gender":"OTHER","bloodGroup":"O_POSITIVE"}
                """.formatted(patientUserId, suffix));
        assertThat(patient.statusCode()).isEqualTo(201);
        patientId = patient.body().path("id").asLong();

        JsonNode hospitalAdminAuth = provision(systemAdminToken, "hospital-admin", suffix, UserRole.HOSPITAL_ADMIN);
        String hospitalAdminToken = hospitalAdminAuth.path("accessToken").asText();
        long hospitalAdminUserId = hospitalAdminAuth.at("/user/id").asLong();
        assertAuthenticatedAs(hospitalAdminToken, "HOSPITAL_ADMIN");
        HttpJsonResponse hospital = post("/api/v1/hospitals", hospitalAdminToken, """
                {"adminUserId":%d,"registrationNumber":"E2E-HOSP-%s","name":"E2E Hospital",
                 "hospitalType":"CLINIC","email":"e2e.hospital.%s@example.test","phone":"+911234567890",
                 "addressLine":"1 Verification Road","city":"Bengaluru","state":"Karnataka",
                 "pincode":"560001","totalBeds":10,"availableIcuBeds":2,"emergencyAvailable":true}
                """.formatted(hospitalAdminUserId, suffix, suffix));
        assertThat(hospital.statusCode()).isEqualTo(201);
        hospitalId = hospital.body().path("id").asLong();

        JsonNode doctorAuth = provision(systemAdminToken, "doctor", suffix, UserRole.DOCTOR);
        String doctorToken = doctorAuth.path("accessToken").asText();
        long doctorUserId = doctorAuth.at("/user/id").asLong();
        assertAuthenticatedAs(doctorToken, "DOCTOR");
        HttpJsonResponse doctor = post("/api/v1/doctors", hospitalAdminToken, """
                {"userId":%d,"hospitalId":%d,"medicalLicenseNo":"E2E-LIC-%s","fullName":"Dr E2E",
                 "specialization":"General Medicine","department":"OPD","qualification":"MBBS",
                 "experienceYears":3,"consultationFee":500,"emergencyPriorityFee":750,"avgConsultationMins":15}
                """.formatted(doctorUserId, hospitalId, suffix));
        assertThat(doctor.statusCode()).isEqualTo(201);
        doctorId = doctor.body().path("id").asLong();
        HttpJsonResponse doctorProfile = get("/api/v1/doctors/user/" + doctorUserId, doctorToken);
        assertThat(doctorProfile.statusCode()).isEqualTo(200);
        assertThat(doctorProfile.body().path("id").asLong()).isEqualTo(doctorId);

        HttpJsonResponse users = get("/api/v1/users?role=PATIENT&activeOnly=true", systemAdminToken);
        assertThat(users.statusCode()).isEqualTo(200);
        assertThat(users.body().path("content").isArray()).isTrue();
    }

    private JsonNode provision(String token, String prefix, String suffix, UserRole role) throws Exception {
        String email = prefix + "." + suffix + "@example.test";
        String body = """
                {"email":"%s","phone":"+9188%s","password":"%s","role":"%s"}
                """.formatted(email, phoneDigits(prefix, suffix), PASSWORD, role);
        assertThat(post("/api/v1/auth/register", null, body).statusCode()).isEqualTo(400);
        HttpJsonResponse response = post("/api/v1/users", token, body);
        assertThat(response.statusCode()).isEqualTo(201);
        userIds.add(response.body().path("id").asLong());
        return login(email);
    }

    private JsonNode register(String rolePrefix, String suffix, UserRole role) throws Exception {
        String email = rolePrefix + "." + suffix + "@example.test";
        HttpJsonResponse response = post("/api/v1/auth/register", null, """
                {"email":"%s","phone":"+9188%s","password":"%s","role":"%s"}
                """.formatted(email, phoneDigits(rolePrefix, suffix), PASSWORD, role));
        assertThat(response.statusCode()).isEqualTo(201);
        long userId = response.body().at("/user/id").asLong();
        assertThat(userId).isPositive();
        userIds.add(userId);
        return response.body();
    }

    private JsonNode login(String email) throws Exception {
        HttpJsonResponse response = post("/api/v1/auth/login", null, """
                {"identifier":"%s","password":"%s"}
                """.formatted(email, PASSWORD));
        assertThat(response.statusCode()).isEqualTo(200);
        return response.body();
    }

    private void assertAuthenticatedAs(String token, String role) throws Exception {
        HttpJsonResponse me = get("/api/v1/auth/me", token);
        assertThat(me.statusCode()).isEqualTo(200);
        assertThat(me.body().path("role").asText()).isEqualTo(role);
    }

    private HttpJsonResponse post(String path, String token, String json) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(baseUri(path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json));
        if (token != null) request.header("Authorization", "Bearer " + token);
        return response(httpClient.send(request.build(), HttpResponse.BodyHandlers.ofString()));
    }

    private HttpJsonResponse get(String path, String token) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(baseUri(path)).GET();
        if (token != null) request.header("Authorization", "Bearer " + token);
        return response(httpClient.send(request.build(), HttpResponse.BodyHandlers.ofString()));
    }

    private HttpJsonResponse response(HttpResponse<String> response) throws Exception {
        JsonNode body = response.body().isBlank() ? objectMapper.createObjectNode() : objectMapper.readTree(response.body());
        return new HttpJsonResponse(response.statusCode(), body);
    }

    private URI baseUri(String path) {
        return URI.create("http://127.0.0.1:" + port + path);
    }

    private String phoneDigits(String rolePrefix, String suffix) {
        int prefix = Math.abs(rolePrefix.hashCode() % 100);
        return String.format("%02d%s", prefix, suffix.replaceAll("[a-f]", "7"));
    }

    private record HttpJsonResponse(int statusCode, JsonNode body) {}
}

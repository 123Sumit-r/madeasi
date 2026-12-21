# MADEASI / MediQueue — REST API Endpoints Reference

## Local patient discovery and booking

These patient-only reads use JWT and the original database.

- `GET /api/v1/search/options` supplies eligible cities, recorded languages, visit types and hospital autocomplete entries with names, addresses, localities and PIN codes.
- `GET /api/v1/search/hospitals` combines partial, case-insensitive `q` (hospital name) and `location` (city, locality, address, state or PIN). It also accepts an exact city, type or registered hospital ID. A details page requests the same projection by `hospitalId`.
- `GET /api/v1/search/doctors` matches names or specializations and supports city, language, visit, date, hospital ID, department and specialization. Existing advanced API parameters remain available. Date filters use the live calendar. Cards include conditions treated when recorded.
- `GET /api/v1/doctors/{id}/profile` and the hospital calendar supply the selected doctor's details, supported visits and times. The existing appointment POST checks registered membership, active eligibility, schedules and reservations. Only local numeric hospital and doctor IDs are booking identifiers. An external place ID conveys no booking rights. No external search service is connected.
- `GET /api/v1/patients/me/emergency-updates?page=0` includes the patient's open visits, a 15-item history page, provider names, queue positions, unread count and emergency notices. The upcoming list includes today's waiting visits even after the scheduled start, active consultations and unresolved emergency visits. History pagination does not limit active counts.

## Local live updates (Day 17)

The original patient, doctor and hospital administrator views use STOMP over the same-origin WebSocket endpoint `/api/live`. Use a configured loopback origin. The STOMP CONNECT frame carries the JWT in its Authorization header. Never put credentials in the URL or enable frame logging.

| Subscription | Scope |
| --- | --- |
| `/user/queue/dashboard` | Signed-in user's own dashboard. The server selects recipients from the appointment, affected queues, doctor and hospital owner. |
| `/topic/directory` | Patient discovery screens watching public availability. |
| `/topic/calendar/{hospitalId}` | Patients watching that hospital's public calendar. |

Messages contain only `sync`. Clients cannot publish, select a different user's dashboard or use wildcard destinations. After a commit, refresh the corresponding authorized REST resource. On reconnect, resubscribe and reread current state. The UI uses a one-second initial reconnect delay, doubling to a maximum of 15 seconds, and visible pages fall back to 20-second refreshes when disconnected.

The patient-only `GET /api/v1/patients/me/emergency-updates` now includes the latest appointment page and today's waiting positions for the caller. A position counts waiting or booked visits by priority and token, excluding visits already in consultation. A doctor can read `GET /api/v1/doctors/me/queue-paused` or set `PUT /api/v1/doctors/me/queue-paused?paused=true` (or `false`) for today in IST. **Call next** uses the existing appointment status endpoint to start the first waiting consultation.

## REST conventions

**Base URL:** `/api/v1`  
**Auth Scheme:** Stateless JWT Bearer (`Authorization: Bearer <token>`)  
**Standard Error Payload:** `ApiErrorResponse(timestamp, status, error, message, path, validationErrors)`  
**Standard Page Payload:** `PagedResponse<T>(content, page, size, totalElements, totalPages, last)`

---

## 1. Authentication (`AuthController` — `/api/v1/auth`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public (`permitAll`) | `201 Created` → `AuthResponse` (BCrypt hash; rejects `SYSTEM_ADMIN`) |
| `POST` | `/api/v1/auth/login` | Public (`permitAll`) | `200 OK` → `AuthResponse` (`identifier` email/phone + password; `401` on invalid/disabled) |
| `GET` | `/api/v1/auth/me` | Authenticated | `200 OK` → `UserResponse` for current JWT subject |

---

## 2. Users (`UserController` — `/api/v1/users`)

| Method | Path | Authorization (`@PreAuthorize`) | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/users` | `SYSTEM_ADMIN` | `201 Created` → `UserResponse` (BCrypt encoded) |
| `GET` | `/api/v1/users/{id}` | `SYSTEM_ADMIN` or self (`#id`) | `200 OK` → `UserResponse` |
| `GET` | `/api/v1/users/by-email?email=...` | `SYSTEM_ADMIN` or matching email | `200 OK` → `UserResponse` |
| `GET` | `/api/v1/users/by-phone?phone=...` | `SYSTEM_ADMIN` or phone owner | `200 OK` → `UserResponse` |
| `GET` | `/api/v1/users/exists/email?email=...` | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN` | `200 OK` → `{"exists": boolean}` |
| `GET` | `/api/v1/users/exists/phone?phone=...` | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN` | `200 OK` → `{"exists": boolean}` |
| `GET` | `/api/v1/users?role=...&activeOnly=true` | `SYSTEM_ADMIN` (or `HOSPITAL_ADMIN` when `role=DOCTOR`) | `200 OK` → `PagedResponse<UserResponse>` |
| `PATCH` | `/api/v1/users/{id}/verification` | `SYSTEM_ADMIN` | `200 OK` → `UserResponse` |
| `PATCH` | `/api/v1/users/{id}/status` | `SYSTEM_ADMIN` | `200 OK` → `UserResponse` |
| `PATCH` | `/api/v1/users/{id}/last-login` | `SYSTEM_ADMIN` or self (`#id`) | `200 OK` → `UserResponse` |

---

## 3. Hospitals (`HospitalController` — `/api/v1/hospitals`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/hospitals` | `SYSTEM_ADMIN` or `HOSPITAL_ADMIN` (own `adminUserId`) | `201 Created` → `HospitalResponse` |
| `GET` | `/api/v1/hospitals/{id}`, `/registration/{regNo}`, `/city/{city}`, `/type/{type}`, `/emergency`, `/search?name=` | Authenticated | Directory & bed availability lookups |
| `GET` | `/api/v1/hospitals/admin/{adminUserId}` | `SYSTEM_ADMIN` or self (`#adminUserId`) | `200 OK` → `List<HospitalResponse>` |
| `PATCH` | `/api/v1/hospitals/{id}/beds` | `SYSTEM_ADMIN` or owning `HOSPITAL_ADMIN` | `200 OK` → `HospitalResponse` |

---

## 4. Patients (`PatientController` — `/api/v1/patients`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/patients` | `SYSTEM_ADMIN`, or `PATIENT`/`HOSPITAL_ADMIN` for self `userId` | `201 Created` → `PatientResponse` |
| `GET` | `/api/v1/patients/{id}`, `/health-id/{healthId}` | `SYSTEM_ADMIN`, owner patient, or consented doctor/hospital admin | `200 OK` → `PatientResponse` |
| `GET` | `/api/v1/patients/health-id/{healthId}/exists` | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN`, `DOCTOR`, `LAB_STAFF` | `200 OK` → `{"exists": boolean}` |
| `GET` | `/api/v1/patients/user/{userId}` | `SYSTEM_ADMIN` or self (`#userId`) | `200 OK` → `PatientResponse` |
| `GET` | `/api/v1/patients/search?name=...` | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN`, `DOCTOR` | `200 OK` → `PagedResponse<PatientResponse>` |
| `PUT` | `/api/v1/patients/{id}` | `SYSTEM_ADMIN` or owner patient | `200 OK` → `PatientResponse` |

---

## 5. Doctors (`DoctorController` — `/api/v1/doctors`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/doctors` | `SYSTEM_ADMIN` or owning hospital's `HOSPITAL_ADMIN` | `201 Created` → `DoctorResponse` |
| `GET` | `/api/v1/doctors/{id}`, `/license/{no}`, `/hospital/{id}`, `/hospital/{id}/available`, `/hospital/{id}/department/{dept}`, `/search?specialization=` | Authenticated | Directory & availability |
| `GET` | `/api/v1/doctors/user/{userId}` | `SYSTEM_ADMIN` or self (`#userId`) | `200 OK` → `DoctorResponse` |
| `PATCH` | `/api/v1/doctors/{id}/availability` | `SYSTEM_ADMIN`, doctor owner, or owning `HOSPITAL_ADMIN` | `200 OK` → `DoctorResponse` |

---

## 6. Appointments (`AppointmentController` — `/api/v1/appointments`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/appointments` | `SYSTEM_ADMIN`, owner patient, or target hospital admin | `201 Created` → `AppointmentResponse` |
| `GET` | `/api/v1/appointments/{id}` | `SYSTEM_ADMIN`, participant patient/doctor, or hospital admin | `200 OK` → `AppointmentResponse` |
| `GET` | `/api/v1/appointments/patient/{patientId}` | `SYSTEM_ADMIN`, owner patient, or consented doctor/hospital | `200 OK` → `PagedResponse<AppointmentResponse>` |
| `GET` | `/api/v1/appointments/queue`, `/queue/count` | `SYSTEM_ADMIN`, owning `HOSPITAL_ADMIN`, or assigned `DOCTOR` | Live queue & count |
| `GET` | `/api/v1/appointments/hospital/{hospitalId}?date=...` | `SYSTEM_ADMIN` or owning `HOSPITAL_ADMIN` | `200 OK` → `PagedResponse<AppointmentResponse>` |
| `PATCH` | `/api/v1/appointments/{id}/status`, `/{id}/priority` | `SYSTEM_ADMIN`, assigned doctor, or owning `HOSPITAL_ADMIN` | `200 OK` → `AppointmentResponse` |

---

## 7. Clinical Records, Payments, Diagnostics, Consents & Governance

- **`/api/v1/health-records` (`HealthRecordController`):** `POST` (doctor/hospital admin in hospital), `GET /{id}`, `/code/{recordCode}`, `/appointment/{appointmentId}`, `/patient/{patientId}`, `/patient/{patientId}/hospital/{hospitalId}`, `/doctor/{doctorId}` (patient owner, creating doctor, or consented hospital staff).
- **`/api/v1/payments` (`PaymentController`):** `POST`, `GET /{id}`, `/reference/{ref}`, `/gateway-order/{orderId}`, `/appointment/{id}`, `/patient/{patientId}`, `/hospital/{hospitalId}`, `PATCH /{id}/status` (owner patient or owning `HOSPITAL_ADMIN`; status PATCH restricted to `SYSTEM_ADMIN` / owning `HOSPITAL_ADMIN`).
- **`/api/v1/diagnostic-reports` (`DiagnosticReportController`):** `POST`, `GET /{id}`, `/code/{code}`, `/external-ref/{ref}`, `/patient/{patientId}`, `/hospital/{hospitalId}`, `/doctor/{doctorId}`, `/appointment/{id}`, `/health-record/{id}`, `PATCH /{id}/status` (patient, ordering doctor, `LAB_STAFF`, or owning `HOSPITAL_ADMIN`).
- **`/api/v1/feedback` (`FeedbackController`):** `POST` (patient owner), `GET /{id}` (anonymous masks `patientId`), `/appointment/{id}`, `/hospital/{id}`, `/doctor/{id}`, `/patient/{patientId}` (patient owner).
- **`/api/v1/notifications` (`NotificationController`):** `POST` (`SYSTEM_ADMIN`/`HOSPITAL_ADMIN`/`DOCTOR`), `GET /{id}`, `/user/{userId}` (+ `/unread`, `/unread-count`), `/appointment/{id}`, `PATCH /{id}/read` (owner), `PATCH /{id}/delivery-status` (admin).
- **`/api/v1/hospital-services` (`HospitalServiceController`):** `POST` & `PATCH /{id}/availability` (owning `HOSPITAL_ADMIN` / `SYSTEM_ADMIN`), `GET` lookups (authenticated).
- **`/api/v1/ai-triage` (`AiTriageController`):** `POST`, `GET /{id}`, `/appointment/{id}`, `/patient/{patientId}`, `/urgency/{urgency}` (`AiTriageResponse` includes `guidanceDisclaimer`: preliminary guidance only, not a medical diagnosis).
- **`/api/v1/patient-consents` (`PatientConsentController`):** `POST` (patient owner), `GET /{id}`, `/patient/{patientId}`, `/patient/{patientId}/hospital/{hospitalId}/active`, `/hospital/{hospitalId}` (owning admin), `/check`, `PATCH /{id}/revoke` (patient owner).
- **`/api/v1/audit-logs` (`AuditLogController`):** `POST`, `GET /{id}`, `/patient/{patientId}`, `/actor/{actorUserId}` (`SYSTEM_ADMIN` or self), `/target`, `/action/{action}` — **Strictly restricted to `ROLE_SYSTEM_ADMIN` / `ROLE_HOSPITAL_ADMIN`**.
# 2026-12-14 Clinical workflow additions

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/appointments/availability?hospitalId=...&doctorId=...&date=YYYY-MM-DD` | Authenticated | Unoccupied 30-minute slots between 09:00 and 16:30. |
| `PATCH` | `/api/v1/appointments/{id}/cancel` | `SYSTEM_ADMIN` or appointment participant | Cancels a consultation that has not started. |
| `PATCH` | `/api/v1/appointments/{id}/reschedule` | `SYSTEM_ADMIN` or appointment participant | Body: `appointmentDate`, `slotTime`; validates and books an available slot. |
| `POST` | `/api/v1/ai-triage/assess` | Patient owner or authorized clinical/admin staff | Sends anonymized assessment data to FastAPI, saves a triage log, and returns availability/fallback flags. Preliminary guidance only, not diagnosis or prescription. |

---

## 8. Health & AI Microservice Endpoints

| Service | Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Spring Boot Backend | `GET` | `/actuator/health` | Public (`permitAll`) | Readiness/liveness health check (`200 OK`) |
| FastAPI AI Service | `GET` | `/health` | Internal service call | Returns service readiness JSON |
| FastAPI AI Service | `POST` | `/api/v1/triage/assess` | Internal service call (no PII) | Anonymized symptom triage & wait-time prediction with non-diagnosis disclaimer |


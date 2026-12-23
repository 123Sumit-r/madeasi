# MADEASI / MediQueue — REST API Endpoints Reference

## Day 21 · Consultations and medical history

Local accounts use `/api/v1/consultations` with the existing JWT. The ID below is the appointment ID. The server derives the patient, doctor and hospital from that visit. A doctor must select the matching active listing via the existing `X-Doctor-Site` mechanism. A missing header selects the first operational listing. No route accepts a Health ID as authorization.

| Method and suffix | Caller | Effect |
| --- | --- | --- |
| GET /mine | Patient | Own self-reported profile, active visit permissions and completed patient-visible summaries in descending order, including signed corrections |
| POST /{id}/start | Treating doctor | Start today's booked or waiting visit, or resume the current visit |
| GET /{id} | Treating doctor | In-progress visit, patient details, saved draft, revision and sharing state |
| PUT /{id}/draft?revision=N | Treating doctor | Save [ClinicalNote](backend/src/main/java/com/mediqueue/dto/ClinicalNote.java) JSON and return the next revision |
| POST /{id}/request | Treating doctor | Request access once for this consultation |
| GET /{id}/access | Treating doctor | Refresh only the sharing state and expiration time after a queue event |
| POST /{id}/consent?grant=true or false | Patient | Share for up to one hour or withdraw permission for this visit |
| GET /{id}/history | Treating doctor | Read patient-facing history across hospitals only during the visit with a current grant |
| POST /{id}/complete?revision=N | Treating doctor | Finalize the saved revision, close the appointment and notify the patient |
| POST /{id}/amendments | Original treating doctor | Append patient-visible JSON fields `reason` and `correction` to a completed record |

The existing patient profile GET and PUT at `/api/v1/patients/me/profile` include optional `previousSurgeries` and `familyHistory`. Medical profile data is self-reported. The local accounts API blocks legacy raw `/health-records` endpoints and general profile access by other roles. Operational appointment responses omit chief complaints outside the patient view. Start and completion use the consultation endpoints. The existing System Admin audit endpoints provide event metadata.

## Day 20 · Doctor applications on local MADEASI

Use `/api/v1/doctor-applications` with a bearer session except for new registration. Application IDs are **user IDs**. Doctor IDs identify a single hospital listing and are still used by appointments and queues. Request models are defined in [DoctorApplicationController](backend/src/main/java/com/mediqueue/controller/DoctorApplicationController.java).

| Method and suffix | Access | Result |
| --- | --- | --- |
| POST | Public | JSON name, email, mobile, password, confirmation and optional invitation token. Creates a DOCTOR draft, returns 201. |
| GET /mine | Email-confirmed doctor | Own application, optional private `draft` and `draftHospital`, invitation context, site settings, evidence metadata and history. Only sites with `operational: true` unlock doctor tools. Legacy accounts have sites without an application. |
| PUT /mine/draft?revision=N | Email-confirmed doctor | Save JSON `Details` for a DRAFT or CHANGES_REQUESTED application. Initially omit the photo and site. A DRAFT can include an approved site and calendar. Each save increments the revision. Reload /mine before continuing. |
| GET /hospitals?q= | Email-confirmed doctor | Up to 50 active approved facilities matching a name or location. |
| PUT /mine?revision=N | Email-confirmed doctor | Multipart submission, correction or re-verification. Send JSON part `details` and individual files. A successful submission clears the draft in the same transaction. |
| POST /sites | Applicant | Request another hospital with a separate calendar and fee. |
| GET /documents/{id} | Owner or System Admin | Audited no-store attachment with generated filename. |
| POST /hospitals/{hospital}/invite | Approved hospital owner | Name, email, specialization, department and optional message. Sends a single-use 48-hour link via the configured provider. No secret returned. |
| GET /hospitals/{hospital} | Approved hospital owner | Roster, invitation summaries and visits affected by deactivation. |
| PUT /hospitals/{hospital}/{doctor} | Approved hospital owner | JSON revision, status, reason, department, fee and optional schedule. Use ACTIVE, REJECTED, SETTINGS or INACTIVE. |
| POST /hospitals/{hospital}/{doctor}/visits/{visit}/cancel | Approved hospital owner | Inactive listing only. Association revision and patient-facing reason required. |
| GET ?q=&specialization=&city=&hospital=&status=&page= | System Admin | 25 per page, zero-based. Search by name or registration number. |
| GET /{id} | System Admin | Application details, professional history, sites and evidence versions. |
| POST /{id}/decision | System Admin | JSON status, revision and required reason. Review transitions are listed in the [report](docs/day-20/REPORT.md). |

Initial submission requires `site` with hospitalId, department, fee and a [DoctorSchedule](backend/src/main/java/com/mediqueue/dto/DoctorSchedule.java) at revision 0. Omit site on corrections. Upload keys are registration, degree, specialty, experience, support1 and support2. The first two are required. Additional specializations require specialty evidence. Use PDF, JPG or PNG up to 5 MiB per file within the 31 MiB request limit. Optional photo is a JPG or PNG data URL of up to 1 MiB decoded, processed separately. Older document versions remain private.

Use `X-Doctor-Site` with an operational doctor ID for the working hospital on existing doctor reads and writes. Omitting it selects the first operational listing owned by the authenticated doctor. Local direct provisioning via `POST /doctors` is closed. The existing login, verification, appointment, queue and live endpoints remain in use. Validation and stale decisions return 400, unauthorized requests 401 or 403, duplicates and schedule conflicts 409. Registration and invitation share a per-peer limit of 40 attempts per 15 minutes (429).

## Day 19 · Local hospital applications

The original local `accounts` profile uses the following paths under `/api/v1/hospital-applications`. Use a bearer token except for account creation. An email confirmation is required before application access. The owner is always inferred from the authenticated account.

| Method and suffix | Access | Behavior |
| --- | --- | --- |
| POST `?draft=false` | Public, rate limited | Multipart registration. Returns 201. Use `draft=true` to defer the three files. Sign in and use the existing email verification flow. |
| GET `/mine` | Hospital Admin | Own details, document metadata, timeline and ten latest application notices. An empty object identifies a legacy administrator. |
| PUT `/mine?revision=N` | Owner | Submit a draft, resubmit corrections with optional replacement files, or edit approved contact, description, emergency service and opening hours. Send the full details part. |
| GET `?status=&city=&name=` | System Admin | List applications ordered by status update. Name and city are case-insensitive substrings. Omit status for all. |
| GET `/{id}` | System Admin | Read details, verification state, documents, open visits and reviewer history. |
| GET `/{id}/documents/{kind}` | Owner or System Admin | Audited attachment download with original media type and generated filename. No public links. |
| POST `/{id}/decision` | System Admin | JSON with `status`, `revision` and required `reason` up to 1,000 characters. |
| POST `/{id}/visits/{visit}/cancel` | System Admin | Suspended hospital only. JSON with `revision` and required patient-facing `reason` up to 500 characters. Preserves the visit and marks it cancelled. |

Multipart parts `details` and (on registration only) `account` use `application/json`. See the [validated request records](backend/src/main/java/com/mediqueue/controller/HospitalApplicationController.java). The three required file keys are `certificate`, `licence`, `authorization`. Optional keys are `support1`, `support2`, `support3`. Each accepts one static PDF, JPG or PNG up to 5 MiB. Total multipart limit is 31 MiB. Existing files remain unless replaced.

Read the latest revision before writes. Invalid state, missing reason or stale revision returns 400. Unauthorized access returns 401 or 403. Inactive directory records return 404. Duplicates return 409. Registration shares the original 40 attempts per peer per 15 minutes and returns 429 when exhausted.

**Local overrides to the general reference below.** Direct staff provisioning via `POST /hospitals`, lookup by registration number and global doctor-account listing require System Admin. Public directory projections omit administrator IDs and registration identifiers. Hospital Admins use the owner list and associated doctors. Unapproved applicants cannot use operational APIs. Local hospital administrators cannot create arbitrary notifications or update delivery status for another account. Application notification types are reserved. The audit API requires System Admin. Patient hospital results include description and website. See the [workflow and tests](docs/day-19/REPORT.md).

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


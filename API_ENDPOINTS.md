# MADEASI / MediQueue — REST API Endpoints Reference

## Day 28.3.3 · Patient queue messages

Each current position includes the read-only boolean `consultationsStarted`. The first call, a recorded consultation start or an existing completed visit for that doctor and clinic date sets it to true. When `serving` is empty, the flag distinguishes a gap between patients from the time before the first call. Older responses without the flag leave that distinction unknown. The flag does not indicate patient arrival, change eligibility or supply a waiting time.

## Day 28.2 · Patient tracking

The existing personal dashboard response includes hospital `address` and `phone` under each provider. Match cards by appointment ID, never by token. For today's queues, `state` determines the stage. `guidance` adds PREPARE, ARRIVAL, RECEPTION and UNAVAILABLE to the visit states. `approachAlerts` indicates whether the hospital has configured a threshold. These values give advice only. Reception still controls check-in.

Count down from the difference between `estimateInstant` (UTC) and `updated` (offset timestamp) at receipt. Reset on a new snapshot. A missing estimate, a paused queue or a non-waiting stage stops the timer. Respect the server's `arriveBy`, capped by the applicable reporting limit `reportBy`, and `leaveBy`. The server accepts whole travel minutes only. Future plans have no forecast.

The authenticated dashboard subscription still requests a fresh REST snapshot. Deduplicate notices by ID. Queue event types include `QUEUE_CONFIRMED`, `QUEUE_MOVED`, `QUEUE_CHECKED_IN`, `QUEUE_CALLED`, `QUEUE_DELAY`, `QUEUE_ARRIVAL`, `QUEUE_APPROACHING`, `QUEUE_CANCELLED`, `QUEUE_SKIPPED`, `QUEUE_NO_SHOW` and `QUEUE_UPDATE`. Completion uses `VISIT_COMPLETED`.

## Day 28.1 · Virtual queue and arrival

These additions apply to the original local accounts API under `/api/v1`. They supersede older instructions about issuing online tokens at reception. Use the existing bearer token. Clinic dates and clock times are in Asia/Kolkata.

| Method and route | Contract |
|---|---|
| POST `/appointments` or `/appointments/family` | Confirmation allocates a daily token for the actual patient. Self bookings return the appointment including `queueToken`. Family booking returns `id`, which the booker can match to `upcoming`. A booked `followUpId` uses this same flow. |
| GET `/patients/me/emergency-updates?page=0` | Personal, non-cacheable dashboard. Join `positions[].appointment` for today or `scheduled[].appointment` for future visits to `upcoming[].id` and `providers[doctorId]`. `notices` includes QUEUE_UPDATE and emergency messages. |
| PUT `/patients/me/queue/{id}/travel` | Actual patient or booking account, before arrival. Send `{"minutes":25}` to set 0–1440 minutes or `{"minutes":null}` to clear. Returns 200 with no body. |
| GET / PUT `/hospital-admin/{hospitalId}/policy` | Hospital administrator only. Send the existing grace, cutoff, allow-late and release-slot fields with the optional `queue` object below. Omitting the object preserves the existing queue settings. |
| GET `/reception` | Staff hospital only. Today's visits include a `queue` snapshot and zero-based `queue_order` per doctor. Prior unfinished consultations remain available for handoff. |
| POST `/reception/online-search`, `/reception/verify`, `/reception/check-in` | Search with `query`. Verify with appointment `id` and `phone`. Submit that pair as `booking`, the matched `patientId`, `verified:true` and any required late `review`. Returns the original token with WAITING. |
| POST `/reception/{id}/skip?skipped=true` | Send a nonblank `reason` up to 500 characters. Use `false` to restore for verification. Unverified patients remain ineligible. |
| POST `/reception/{id}/no-show` | Requires a staff reason after the applicable cutoff. Slot release follows hospital policy. |
| POST `/reception/walk-in`, `/reception/doctors/{doctor}/next` | Verified walk-ins use available slots. Call Next accepts no patient choice and selects one eligible visit under a doctor lock. |
| POST `/reception/doctors/{doctor}/queue-paused?paused=true` | Use false to resume. The existing PUT `/doctors/me/queue-paused` and doctor emergency leave preview, confirmation and withdrawal also refresh positions. |
| PATCH `/appointments/{id}/cancel` or `/appointments/{id}/reschedule` | A move supplies `appointmentDate` and `slotTime`. An identical replay of a confirmed move preserves the token. A real move retires the old position and allocates a new token in the destination session. |

The position contains `state`, `arrival`, `serving`, `ahead`, `waitMin`, `waitMax`, `estimated`, `arriveBy`, `leaveBy`, `travel`, `eligible`, `expectedSoon`, `approaching`, `delayed`, `availability` and the offset timestamp `updated`. A null time is unavailable. The serving label identifies no patient. The appointment status, physical arrival and queue state are distinct.

Each entry in `scheduled` contains just `appointment` and the nullable saved `travel` minutes. Read token, date and time from the matching appointment. A scheduled card has no serving token or forecast. Show the provider's `arrivalBuffer` as guidance only. Refresh at the interval between the offset timestamps `serverTime` and `nextClinicDay`, then use the live position returned for that appointment. The local application uses `DoctorSchedule.ZONE` (Asia/Kolkata). Never match on the token label alone.

The optional policy fields are `defaultMinutes` (5–240), `arrivalBuffer` (0–360), `checkInGrace` (0–240), `significantDelay` (1–720), `reminderLead` (0–120), `ahead` (up to six values, 0–500), `minutes` (up to six values, 1–720), `allowSkip`, `email`, `reinsertion` (ORIGINAL_SLOT or AFTER_WAITING) and `walkIns` (AVAILABLE_SLOTS, ONLINE_FIRST or CLOSED). Null thresholds disable those reminders. Only an explicit false disables manual skipping.

Connect at `/api/live` with the existing STOMP Authorization header. Subscribe to `/user/queue/dashboard`. The payload is only `sync`. Fetch the authorized snapshot again on connection, reconnection or invalidation. The visible tab polls every 20 seconds while disconnected. See the [queue report](docs/day-28.1/REPORT.md).

## Day 28 · Internal diagnostics

All routes below are relative to `/api/v1` in the local accounts profile. Send the existing bearer token. Doctors with multiple listings use the selected `X-Doctor-Site`. Keep identifiers, mobile numbers, report data, passwords and tokens out of logs.

| Method and route | Access and contract |
|---|---|
| GET, PUT `/lab/admin/{hospital}` | Owning hospital administrator. Read settings, counts, staff and catalog. PUT accepts name, location, contact, hours and active. |
| POST `/lab/admin/{hospital}/catalog` | Owning administrator. Supply name, category, description, preparation, minutes (1–525600), sample and active. Include id to edit. Returns the catalog ID. |
| POST `/lab/admin/{hospital}/staff` | Owning administrator. Supply fullName, email and phone. Returns id and temporaryPassword once. Use the existing login with newPassword. |
| PUT `/lab/admin/{hospital}/staff/{id}` | Supply active, canVerify, qualification and checked. Granting verification requires the administrator to confirm an independent credentials check. |
| GET `/consultations/{id}` | Current doctor. Includes active hospital catalog. |
| PUT `/consultations/{id}/draft?revision=N` | Existing clinical note with optional interpretation and diagnostics. A diagnostic order includes tests (catalog IDs), reason, priority (ROUTINE or URGENT), instructions, required (subset of tests), reviewReason, reviewInstructions, intervalDays and deadline (YYYY-MM-DD). For report review, set followUpRequired false and supply a nonempty required list and reviewReason. Leave the legacy date fields empty. |
| POST `/consultations/{id}/complete?revision=N` | Atomically finalizes the current draft, prescription, order, selected follow-up and queue transition. A stale replay is rejected. |
| GET `/lab/queue`, POST `/lab/queue/search` | Active technician at an enabled laboratory. POST accepts phone in JSON for exact lookup. Other filters are local to the returned hospital worklist. |
| POST `/lab/tests/{id}` | Technician action on an individual ordered test. See commands below. |
| GET `/lab/tests/{id}/events` | Hospital staff. Transition, revision, escalation and estimate history. |
| POST `/lab/tests/{test}/reports/{report}/files` | Draft author. Multipart field file. Up to five static PDFs, PNGs or JPEGs per version, 5 MiB each. |
| GET `/lab/records` | Patient self, authorized family via link, or authorized doctor via visit. Lists tests and released versions. |
| GET `/lab/reports/{id}` | Same patient, family or doctor context. Hospital laboratory staff can also review submitted and draft content. |
| GET `/lab/reports/{id}/download` | Same checks. Returns generated PDF of a release, or a specific protected attachment when file is its UUID. Repeat link or visit on each read. |
| GET `/lab/reviews` | Ordering doctor at the selected listing. Pending requirements and unacknowledged urgent communications. |
| POST `/lab/reviews/{id}` | Ordering doctor, ordered test ID. Send action ADD, REMOVE, EARLIER or ACK and reason. ACK also requires reportId and prior direct contact. |
| GET `/follow-ups/mine`, `/follow-ups/{id}/booking-context` | Includes follow_up_type, optional date, interval, deadline and references. The list includes available_count and required_count. Use the existing self or family appointment endpoint with followUpId. |

### Laboratory commands

Use a JSON body with action and the latest reportId when a report exists. REGISTERED requires verified true and the actual healthId. SAMPLE_COLLECTED applies to sample tests only. IN_PROGRESS starts processing or the procedure. ESTIMATE accepts expected as an IST local date-time or minutes from now. Specify reason after a delay. CANCEL requires reason.

DRAFT accepts observations with parameter, value, unit and reference, plus remarks. Starting a new version requires the prior release ID and reason. SUBMIT needs observations or a supporting file. A distinct authorized verifier can RETURN with reason, VERIFY and RELEASE. FLAG and COMMUNICATE require reason and a verified report. In-app alerts never count as direct communication.

Missing or revoked credentials return 401. Scope or consent denials return 403. Invalid transitions and invalid file content return 400. Live messages contain only a refresh signal.

## Day 24 · Patient identity and prescription handoff

These paths use the original local profile under `/api/v1`. Use an authenticated session and JSON request bodies. Keep contact numbers and Health IDs out of paths and query strings.

| Method and path | Authorization and contract |
| --- | --- |
| GET `/appointments/family` | Verified patient. Returns the caller's previous accountless booking profiles with `id`, `name`, `dob`, `healthId`, `relationship` and `verified`. The last field indicates prior check-in. |
| POST `/appointments/family` | Verified patient. Send `hospitalId`, `doctorId`, `date`, `slot`, `type` and optional `complaint`. Select a previous profile using both `patientId` and `healthId`, or create one using `patient` with `name`, `dob`, `gender` plus optional top-level `contact` and `relationship`. Returns the appointment `id`. |
| POST `/reception/matches` | Active receptionist. Send `name`, `dob` and `phone`. Each match includes only `id`, `name`, `dob` and `healthId` for a patient previously checked in at this hospital. |
| POST `/reception/{id}/consent?grant=true` | Record an accountless patient's express in-person permission during consultation. Use `grant=false` to withdraw it. Only the assigned doctor can use the resulting same-hospital access. |
| POST `/reception/{id}/prescription/{version}/pdf?output=PRINT` | Returns the current issued A4 PDF with `Cache-Control: no-store`. Use `output=DOWNLOAD` for a download. Each request creates an export audit event. |
| POST `/reception/{id}/prescription/{version}/handoff` | The receptionist who requested output confirms delivery once for this version. Further desk exports of that version are closed. |

The last three routes require `verified: true` and the patient's `healthId` in the body. The appointment must belong to the receptionist's hospital. Output and delivery require an accountless, checked-in patient in `CONSULTATION_COMPLETED`. Use the appointment ID and integer version number shown by GET `/reception`. The board adds `accountless`, `shared`, `rx_version` and `handed` without clinical content. The assigned doctor's queue includes `assignedPatient` during the call and consultation.

For new family bookings and new `/reception/walk-in` registrations, a potential duplicate blocks creation until the operator confirms a different person using `distinctFrom` with the exact current candidate IDs. Reuse at reception requires `patientId`, `healthId`, `phone` and identity confirmation. The server repeats the checks at submission. `/reception/verify` returns `appointment_date` and `date_of_birth` as calendar dates in YYYY-MM-DD format. See [identity checks, access and audit](docs/day-24/WORKFLOW.md).

## Day 23 · Reception

Paths below are relative to `/api/v1`. Use the original local profile and authenticated role. Send contact details in JSON bodies. See [workflow and tests](docs/day-23/REPORT.md).

| Caller | Endpoints |
| --- | --- |
| Patient | POST `/appointments/family` with patient name, dob and gender under patient, plus hospitalId, doctorId, date, slot, type and optional complaint |
| Hospital Admin | GET `/hospital-admin/my-hospital`. Under `/hospital-admin/{hospitalId}` use GET or POST `/receptionists`, PATCH `/receptionists/{id}/status`, POST `/receptionists/{id}/reset-access`, GET `/receptionists/activity`, GET or PUT `/policy` and GET `/statistics` |
| Receptionist | GET `/reception` and `/reception/doctors/{doctor}/slots`. POST under `/reception` to `/verify`, `/check-in`, `/identify`, `/walk-in`, `/doctors/{doctor}/next`, `/{id}/no-show` or `/{id}/depart` |
| Doctor | POST `/consultations/{id}/start` after Call Next. Completing the clinical record alerts reception and leaves the visit open until departure |

Temporary login uses POST `/auth/login` with identifier, password and newPassword. No token is issued until the change succeeds. Creation and reset responses include the temporaryPassword once. Never persist these responses or include them in logs.

## Day 22.1 · Association directory

`GET /api/v1/doctor-applications/hospitals` requires a verified doctor session. The optional `city` parameter matches a trimmed city exactly, ignoring case. The optional `q` parameter searches the hospital name, city, locality, state, PIN and address by substring. Combine the parameters to restrict a search to one city. A search without matches returns an empty array. The previous 50-row cutoff has been removed.

Each row includes `id`, `name`, `city`, `state`, `locality`, `address_line`, `pincode`, `is_demo`, `hospital_type`, `opening_hours` and available `departments` as a comma-separated string. No admin identifier, email, documents or credentials are returned. The browser filters this directory for both onboarding and requests for additional sites.

The database view `association_hospitals` requires active, approved and verified facilities with an active, email-confirmed Hospital Admin. Invitations, draft saves, final submissions, additional site requests and roster decisions recheck the policy server-side. `GET /api/v1/doctor-applications/mine` flags `hospitalUnavailable` when a saved choice is no longer eligible. Reopening the draft returns to hospital selection. An invitation remains restricted to its inviting hospital.

## Day 22 · Digital prescriptions

Use the existing authenticated `/api/v1/consultations` base. The appointment ID also identifies the one-to-one consultation session. A version key identifies a single issued document. No Health ID, patient ID, supplied prescriber credentials or client-provided status authorizes an operation.

| Method and suffix | Caller | Effect |
| --- | --- | --- |
| GET /{id} | Treating doctor | Adds server-derived prescriber, patient and facility details to the in-progress workspace |
| PUT /{id}/draft?revision=N | Treating doctor | Optional `prescription` in [ClinicalNote](backend/src/main/java/com/mediqueue/dto/ClinicalNote.java). Its [plan](backend/src/main/java/com/mediqueue/dto/PrescriptionPlan.java) accepts 0–30 manual medicine rows and instructions. Omit it for a visit without a prescription. |
| POST /{id}/complete?revision=N | Treating doctor | Issue the saved plan, if present, and complete the consultation in one transaction |
| GET /mine | Patient | Own history with prescription versions, latest version first per record |
| GET /{id}/history | Treating doctor | Patient-authorized history including prior versions while consent and the current treatment relationship remain valid |
| GET /{id}/prescription-status | Original doctor | Latest version number and state only for a completed visit |
| POST /{id}/prescription/revise?version=N | Original doctor | JSON `reason` and a complete `replacement` plan. Retires N and issues N+1 atomically. |
| POST /{id}/prescription/cancel?version=N | Original doctor | JSON `reason`. Retire the current version without a replacement. |
| GET /prescriptions/{key}/pdf | Owning patient | Private A4 PDF attachment for that version with its current status and no-store headers |

Use the signed-in dashboard to download or print. The browser sends the bearer token in the authorization header. In-app notices link to the protected dashboard section. A stale draft, closed visit, invalid plan or retired version cannot issue a new document. Prescription operations use existing audit metadata and generic dashboard refresh events.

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

---

## 9. Checkup-First Doctor & Reception Queue Endpoints (`local & accounts`)

| Service | Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Doctor Checkup Room | `GET` | `/api/v1/consultations/current` | `ROLE_DOCTOR` (active & verified listing) | Returns the currently assigned (`IN_CONSULTATION` or today's `CALLED`) appointment ID and status, or `{ active: false }` |
| Reception Queue Control | `POST` | `/api/v1/reception/doctors/{doctor}/queue-paused?paused=true\|false` | `ROLE_RECEPTIONIST` (assigned hospital) | Pauses or resumes the doctor's daily queue at the receptionist's hospital and emits live dashboard sync |
| Reception Online Arrival Search | `POST` | `/api/v1/reception/online-search` | `ROLE_RECEPTIONIST` (assigned hospital) | Searches today's pending online arrivals by Appointment ID, Health ID, patient or booker mobile number, or patient name |

---

## 10. Family Members & Privacy Endpoints (`local & !beta`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/family-members` | `ROLE_PATIENT` | Lists linked family members and incoming link requests/consent controls for the signed-in patient |
| `POST` | `/api/v1/family-members/new` | `ROLE_PATIENT` | Registers a dependent/family member without a login account (`identity_verified = false`, independent Health ID) |
| `POST` | `/api/v1/family-members/link` | `ROLE_PATIENT` | Links an existing MADEASI patient via strict multi-factor lookup (Health ID + DOB + mobile); sends consent request to existing accounts |
| `PUT` | `/api/v1/family-members/{linkId}` | `ROLE_PATIENT` (link owner) | Edits relationship label (and unverified dependent demographics before hospital check-in) |
| `PATCH` | `/api/v1/family-members/{linkId}/respond?approve=true\|false` | `ROLE_PATIENT` (target patient) | Approves or declines an incoming Health ID link request |
| `PATCH` | `/api/v1/family-members/{linkId}/medical-access?grant=true\|false` | `ROLE_PATIENT` (target patient) | Explicitly grants or withdraws family medical history and prescription viewing consent |
| `DELETE` | `/api/v1/family-members/{linkId}` | `ROLE_PATIENT` (owner or target) | Removes the relationship link while preserving all patient identities, appointments, records, and prescriptions |
| `GET` | `/api/v1/family-members/{linkId}/overview` | `ROLE_PATIENT` (link owner) | Returns permitted appointment summaries for the linked family member and consent status |
| `GET` | `/api/v1/family-members/{linkId}/medical-history` | `ROLE_PATIENT` (owner + patient/guardian consent) | Returns authorized visit summaries; returns `403 Forbidden` without consent |
| `GET` | `/api/v1/family-members/{linkId}/health-records` | `ROLE_PATIENT` (owner + patient/guardian consent) | Returns unified patient profile, consultation timeline with embedded prescriptions, and follow-up recommendations for an authorized family member; returns `403 Forbidden` without consent |
| `GET` | `/api/v1/family-members/{linkId}/prescriptions/{versionId}/pdf` | `ROLE_PATIENT` (owner + patient/guardian consent) | Downloads authorized family prescription PDF; audited (`EXPORT`); returns `403 Forbidden` without consent |

---

## 11. Follow-up Recommendations & Reminders Endpoints (`local & !beta`)

| Method | Path | Authorization | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/follow-ups/mine` | `ROLE_PATIENT` | Lists the signed-in patient's follow-up recommendations (`RECOMMENDED`, `BOOKED`, `COMPLETED`, `OVERDUE`, `CANCELLED`) dynamically syncing overdue state |
| `GET` | `/api/v1/follow-ups/{id}/booking-context` | `ROLE_PATIENT` (owner or granted family link) | Returns pre-populated patient, hospital, doctor, target date, and follow-up reason metadata for booking |
| `POST` | `/api/v1/follow-ups/{id}/cancel` | `ROLE_PATIENT` (owner or authorized guardian/consent) | Cancels an open follow-up recommendation (`CANCELLED`) and stops future reminders |

- **Consultation & Booking Additions:** `GET /api/v1/consultations/mine` now includes `patient` summary metadata alongside `records`, `access`, and `followUps`. `PUT /api/v1/consultations/{id}/draft` accepts `followUpRequired`, `followUpDays`, and `followUpReason`. `GET /api/v1/consultations/{id}` returns `follow_up_context` (`Follow-up Visit` badge and previous consultation reference). `POST /api/v1/appointments` and `POST /api/v1/appointments/family` accept optional `followUpId` to link a follow-up recommendation as `BOOKED` and mark `visit_type = FOLLOW_UP`.


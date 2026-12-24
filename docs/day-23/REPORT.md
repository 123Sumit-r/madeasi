# Day 23 · Reception and queue operations

24 December 2026 · Original Windows app · Local and accounts profiles

## Handoff

The previous documented milestone was Day 22.1. Commit bd9794e preceded 40 modified paths and 20 untracked entries, including the prescription and eligibility work. The last saved changes concerned Hospital Admin operations and reset notices. Migration 19 was already present in PostgreSQL. The checkout initially failed to compile at the missing DoctorSchedule reference in HospitalOperationsService. The handoff was reconstructed from files, timestamps, Git and PostgreSQL. Earlier changes remain in the working tree.

## Using the change

Run `.\start-madeasi.cmd` from C:\mediqueue and open [MADEASI](http://localhost:5173). The original launcher retains restricted Resend. For offline testing use the existing StartMock backend workflow in [local authentication](../../LOCAL_AUTHENTICATION.md).

1. A Hospital Admin opens **Reception & queue** to create an active staff account or manage its access. Supply the generated password privately and dismiss it. Reset again if lost. Staff choose their own password during login before the server issues a JWT.
2. Use **Settings** to enter minutes from the scheduled start. Clearing the fields restores manual review. Reception records a review for late check-ins and a reason for every no-show. No automatic no-show job runs. A retained slot stays occupied.
3. Online bookings receive an appointment ID. The family option creates a separate patient record. Reception looks up the appointment using its ID and the booking account’s registered number, verifies the attending patient and confirms arrival. Existing reservations without arrival timestamps stay out of Call Next.
4. For a walk-in, look up the Health ID and contact before creating a new record. A verified online patient can be linked, as can a previously checked-in accountless record at the same hospital. New records require name, birth date, gender and contact. Select a doctor, open slot and visit type. Share the displayed Health ID for future visits.
5. Reception calls the next checked-in token by priority and token number. The assigned doctor starts the called consultation and completes the clinical note, optionally with a prescription. Reception sees a completion alert and confirms departure before the next call.

Clinical completion uses CONSULTATION_COMPLETED. Departure uses VISIT_COMPLETED. Existing COMPLETED records remain readable. Consent and clinical notifications follow the patient account. A booking account cannot read a relative’s chart merely because it arranged the appointment. Accountless patients have no online chart inbox. Repeated family bookings currently create separate records without automatic matching or merging.

## Access and configuration

- Hospital Admin operations require the owning active hospital and role. The desk derives its hospital from the authenticated staff assignment. Clinical endpoints are unavailable to receptionists.
- Generated passwords use SecureRandom and the configured password policy. BCrypt hashes and optional expiry timestamps are stored. Set `ACCOUNTS_RECEPTIONIST_TEMPORARY_MINUTES` to an approved positive number before backend startup to apply expiry to subsequent creations and resets. Without it, temporary passwords have no time limit. They become unusable on successful change or reset.
- Password changes invalidate password-bound JWTs and unused reset links. Reset closes active receptionist sockets. No refresh-token store was found. Optional recovery uses the existing PasswordRecovery dispatch after commit. A requested link does not guarantee provider delivery. Mock mode skips admin-triggered mail. No real email was sent.
- Queue mutations reuse the ordered doctor locks. PostgreSQL enforces slot and token uniqueness. Status changes and manual checks are audited. Authenticated STOMP events request a refresh after commit. The payload is a sync signal.

## Verification

| Check | Result |
| --- | --- |
| Maven offline test, original cached repository | 187 passed, zero failed or skipped |
| Node frontend tests | 47 passed |
| FastAPI unittest discovery | 5 passed |
| Frontend oxlint and production build with VITE_ACCOUNTS=true | Passed |
| Migration 20 on mediqueue_db | Committed twice, schema validation passed |
| Isolated API, PostgreSQL and STOMP workflow | Passed |
| Headless Chrome on the accounts production build | Passed admin creation/reset, one-time display, forced change, 390px walk-in and Call Next |
| Original launcher configuration check | Passed ACL, Resend configuration and database connectivity without delivery |

The first baseline run overlapped recompilation and failed with missing classes. The subsequent complete Maven run finished successfully. The original database retained 47 users, 6 patients, 10 hospitals, 28 doctor listings and 5 appointments (3 waiting, 1 completed, 1 cancelled). It has no synthetic receptionists or policies.

The [workflow harness](../../frontend/e2e/reception.cjs) checked cross-hospital staff management, lookup and departure, role denial, temporary expiry, session revocation including an open socket, suspension and reactivation, emergency leave and restoration, parallel booking and check-in, new and linked walk-ins, queue pause, concurrent token issuance and Call Next, manual and configured late/no-show decisions, consultation, prescription issue, family chart separation, live notification and departure.

For a repeat run use a dedicated schema-only PostgreSQL copy with pgcrypto and a name matching `madeasi_reception_qa_[0-9]+`. Start the local backend on loopback port 18127 with DB_URL targeting that copy, EMAIL_PROVIDER=mock, EMAIL_DEVELOPMENT=true and APP_BASE_URL=http://localhost:5173. Set RECEPTION_QA_DB to the copy name and run `node frontend/e2e/reception.cjs` with Node 24 and DB_PASSWORD available. The test inserts fresh synthetic fixtures and needs at least eight future five-minute slots and a few elapsed minutes on the current IST day. For the Chrome check, build with VITE_ACCOUNTS=true, make Playwright available on NODE_PATH, leave port 5173 free and set RECEPTION_BROWSER=1. The QA process and preview server were stopped. The isolated database madeasi_reception_qa_6290519 remains for inspection.

The historical Day 20–22 browser scripts that assume doctor-controlled queue advancement were not rerun. Docker beta and real mail delivery were outside this verification. Next, update the older end-to-end scenarios and run a staffed hospital acceptance session including family identity reconciliation and accountless prescription handoff.

## Files changed in this continuation

- [backend/src/main/java/com/mediqueue/account/PasswordPolicy.java](../../backend/src/main/java/com/mediqueue/account/PasswordPolicy.java)
- [backend/src/main/java/com/mediqueue/account/PasswordRecovery.java](../../backend/src/main/java/com/mediqueue/account/PasswordRecovery.java)
- [backend/src/main/java/com/mediqueue/controller/AppointmentController.java](../../backend/src/main/java/com/mediqueue/controller/AppointmentController.java)
- [backend/src/main/java/com/mediqueue/controller/HospitalAdminOpsController.java](../../backend/src/main/java/com/mediqueue/controller/HospitalAdminOpsController.java)
- [backend/src/main/java/com/mediqueue/controller/PatientEmergencyController.java](../../backend/src/main/java/com/mediqueue/controller/PatientEmergencyController.java)
- [backend/src/main/java/com/mediqueue/controller/ReceptionController.java](../../backend/src/main/java/com/mediqueue/controller/ReceptionController.java)
- [backend/src/main/java/com/mediqueue/dto/LoginRequest.java](../../backend/src/main/java/com/mediqueue/dto/LoginRequest.java)
- [backend/src/main/java/com/mediqueue/entity/Appointment.java](../../backend/src/main/java/com/mediqueue/entity/Appointment.java)
- [backend/src/main/java/com/mediqueue/repository/AppointmentRepository.java](../../backend/src/main/java/com/mediqueue/repository/AppointmentRepository.java)
- [backend/src/main/java/com/mediqueue/security/AccessControlService.java](../../backend/src/main/java/com/mediqueue/security/AccessControlService.java)
- [backend/src/main/java/com/mediqueue/security/JwtService.java](../../backend/src/main/java/com/mediqueue/security/JwtService.java)
- [backend/src/main/java/com/mediqueue/security/LiveSocket.java](../../backend/src/main/java/com/mediqueue/security/LiveSocket.java)
- [backend/src/main/java/com/mediqueue/security/SecurityConfig.java](../../backend/src/main/java/com/mediqueue/security/SecurityConfig.java)
- [backend/src/main/java/com/mediqueue/service/Consultations.java](../../backend/src/main/java/com/mediqueue/service/Consultations.java)
- [backend/src/main/java/com/mediqueue/service/DiscoveryService.java](../../backend/src/main/java/com/mediqueue/service/DiscoveryService.java)
- [backend/src/main/java/com/mediqueue/service/DoctorApplications.java](../../backend/src/main/java/com/mediqueue/service/DoctorApplications.java)
- [backend/src/main/java/com/mediqueue/service/DoctorCalendar.java](../../backend/src/main/java/com/mediqueue/service/DoctorCalendar.java)
- [backend/src/main/java/com/mediqueue/service/EmergencyLeaveService.java](../../backend/src/main/java/com/mediqueue/service/EmergencyLeaveService.java)
- [backend/src/main/java/com/mediqueue/service/HospitalOperationsService.java](../../backend/src/main/java/com/mediqueue/service/HospitalOperationsService.java)
- [backend/src/main/java/com/mediqueue/service/LiveUpdates.java](../../backend/src/main/java/com/mediqueue/service/LiveUpdates.java)
- [backend/src/main/java/com/mediqueue/service/Prescriptions.java](../../backend/src/main/java/com/mediqueue/service/Prescriptions.java)
- [backend/src/main/java/com/mediqueue/service/Reception.java](../../backend/src/main/java/com/mediqueue/service/Reception.java)
- [backend/src/main/java/com/mediqueue/service/impl/AppointmentServiceImpl.java](../../backend/src/main/java/com/mediqueue/service/impl/AppointmentServiceImpl.java)
- [backend/src/main/java/com/mediqueue/service/impl/AuthServiceImpl.java](../../backend/src/main/java/com/mediqueue/service/impl/AuthServiceImpl.java)
- [database/migrations/20_local_receptionist_access.sql](../../database/migrations/20_local_receptionist_access.sql)
- [frontend/e2e/reception.cjs](../../frontend/e2e/reception.cjs)
- [frontend/src/App.jsx](../../frontend/src/App.jsx)
- [frontend/src/account/IdentityFields.jsx](../../frontend/src/account/IdentityFields.jsx)
- [frontend/src/account/ReceptionSettings.jsx](../../frontend/src/account/ReceptionSettings.jsx)
- [frontend/src/account/reception.js](../../frontend/src/account/reception.js)
- [frontend/src/context/AuthContext.jsx](../../frontend/src/context/AuthContext.jsx)
- [frontend/src/pages/DoctorVisit.jsx](../../frontend/src/pages/DoctorVisit.jsx)
- [frontend/src/pages/Login.jsx](../../frontend/src/pages/Login.jsx)
- [frontend/src/pages/dashboards/DoctorDashboard.jsx](../../frontend/src/pages/dashboards/DoctorDashboard.jsx)
- [frontend/src/pages/dashboards/HospitalAdminDashboard.jsx](../../frontend/src/pages/dashboards/HospitalAdminDashboard.jsx)
- [frontend/src/pages/dashboards/PatientDashboard.jsx](../../frontend/src/pages/dashboards/PatientDashboard.jsx)
- [frontend/src/pages/dashboards/Reception.jsx](../../frontend/src/pages/dashboards/Reception.jsx)
- [frontend/src/services/authService.js](../../frontend/src/services/authService.js)
- [frontend/src/utils/authRoutes.js](../../frontend/src/utils/authRoutes.js)
- [frontend/tests/reception.test.mjs](../../frontend/tests/reception.test.mjs)
- [README.md](../../README.md), [API_ENDPOINTS.md](../../API_ENDPOINTS.md), [DATABASE_MIGRATION_GUIDE.md](../../DATABASE_MIGRATION_GUIDE.md), [PROJECT_STATUS.md](../../PROJECT_STATUS.md) and this report.

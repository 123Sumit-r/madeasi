# MADEASI V1.1 · Day 24 acceptance report

24 December 2026 · Original Windows application, local profile, PostgreSQL 17

**Local synthetic acceptance passed for scenarios A–E.** See the [hospital workflow and access rules](WORKFLOW.md), [browser instructions](BROWSER_TESTS.md), [API reference](../../API_ENDPOINTS.md) and [migration guide](../../DATABASE_MIGRATION_GUIDE.md).

## Baseline and scope

The working tree at bd9794e already contained the Day 23 work and earlier uncommitted changes. The local queue, registration, consent, prescription, scheduling, WebSocket, access and migration code was checked against the Day 23 handoff. The original database had migration 20. The prior baseline was 187 backend, 47 frontend and 5 FastAPI tests. The Day 20–22 browser path still expected doctors to advance the queue. Family creation always allocated a new profile and accountless patients lacked an authenticated desk handoff.

The implementation extends the current appointment, patient, consent, prescription version, PDF, staff and audit services. No new queue priority, automatic no-show, temporary-password duration or mail provider was introduced. There were no real messages, QR features, public deployment, tunnels, Git pushes or changes to the Docker application.

## Hospital acceptance

| Scenario | Evidence |
| --- | --- |
| A · Registered patient | Chrome patient login, Noida and hospital name search, hospital listing and doctor selection, booking and live tracking. Reception verified the number and actual patient, checked in, called and closed the visit through its own API. The doctor saved a draft, issued a prescription and completed the consultation. The patient reviewed history, downloaded and requested printing. |
| B · Family | New and repeat bookings use the same actual patient ID. A guessed ID, wrong Health ID and an unrelated account were refused. Two different relatives shared the booking number. After in-person permission the doctor received only the attending relative's prior consultation. Withdrawal removed access. The booking account's history contained only its own visit. |
| C · New walk-in | An accountless patient received a Health ID and queue token. After clinical completion the desk opened a finalized PDF, requested print, confirmed handoff and recorded departure. |
| D · Returning walk-in | Health ID and contact lookup and manual candidate selection reused the original row. A later visit retrieved the prior diagnosis and issued version with consent. Another hospital received no candidate. |
| E · Mixed queue | Two staff accounts raced check-in and Call Next. Four distinct tokens covered online and walk-in arrivals. Calls followed the existing ordering. One competing completion succeeded, producing one record and one completion notice for the monitored receptionist. Call Next remained blocked until departure. |

**Operational policies.** Tested on-time check-in, review for an unset threshold, grace-period arrival, rejection outside grace, no-show reason and cutoff, retained slot, rescheduling, cancellation, queue pause, emergency leave and restoration. Test-specific policy values were confined to synthetic hospitals.

**Authorization.** The live harness exercised all five roles, JWT rejection on reset and suspension, socket revocation, forced password change, reactivation, mock reset and BCrypt storage. Cross-site staff management, departure, matching and PDF requests were denied. Reception could not edit the clinical draft. The patient, booking account, unrelated patient, hospital administrator and system administrator did not obtain the relative's PDF through the owner route. A doctor received no desk export permission. Wrong identity, pre-issue, different staff receipt without prior export, registered patient desk export, duplicate delivery access and post-departure access were denied.

**Real-time updates.** STOMP messages were checked for a plain sync signal and the other hospital's receptionist received none. The API run observed emergency leave, arrival, assignment, completion, departure, advancement, cancellation and rescheduling signals. Browser queue tracking and the notification log supported these observations. Chrome also recovered after an intentional socket close with a single dashboard subscription and a fresh REST request. Client tests exercise fallback polling, subscription sharing and logout cleanup.

## Verification

| Check | Final result |
| --- | --- |
| Maven offline with the default tests plus LocalAccountsIT and AccountEmailIT | 194 passed, 0 failed, 0 skipped |
| Frontend Node test runner | 49 passed |
| FastAPI unittest discovery | 5 passed |
| Automated test total | 248 passed, 0 failed |
| Frontend lint and production build with accounts enabled | Passed |
| Live API and STOMP acceptance | Passed on isolated fixtures |
| Chrome desktop, tablet and mobile | Passed across the two browser harnesses with 33 synthetic screenshots and two sample PDFs |
| Original launcher configuration, ACL and database check | Passed without sending mail |

The counts exclude browser steps, API assertions and repeated test runs. The 194 backend cases include the original 187 and seven existing integration cases. The opt-in Day 7 fixture provisioner, historical account, profile, calendar and hospital scripts with separate data setup, and Docker-only test paths were outside the local acceptance run. The schema-only QA database had no Riverleaf demo dataset, so the demo-only assertion and separate seeded Day 22.1 directory checks were not exercised. The current suite used approved synthetic hospitals.

### Findings during verification

- A repository test assumed the inserted hospital would be on an unsorted first page containing ten rows. It failed once with ten pre-existing matching rows. Sorting the two affected queries by descending ID made the test deterministic.
- The first concurrent completion fixture omitted required medicine form and strength. Both attempts were correctly rejected. The corrected fixture tested the intended race.
- The mobile harness initially read the Dismiss button as part of the Health ID. The output request was denied. The test now captures the identifier only. The family screenshot initially matched two fieldsets and now targets the named booking group.
- The browser exposed a same-day check-in failure. A JDBC date serialized in UTC could be the prior calendar day. Verification now returns calendar strings for birth and appointment dates. Both values are asserted. A stale call receipt was also cleared when the visit state changed.
- AccountEmailIT activates its existing beta mail test profile. Its unrelated background scheduler logged a missing beta_feedback relation on the isolated local schema. All five mocked mail cases passed. No beta schema was installed or Docker deployment used.
- Screenshot review found a previous appointment's waiting receipt could linger while a new identity was being verified. The form now clears it when staff change the arrival type or edit the next patient's details.

## Preservation and handoff

Migration [21](../../database/migrations/21_local_patient_handoff.sql) adds a nullable relationship label, lookup indexes and one staff receipt per prescription version. It committed twice in isolated QA before two commits on the original database. Counts and aggregate comparisons of ordered original row content matched before and after, excluding only the new nullable column. Both health records and prescription versions remained empty in the original database. No synthetic clinical records were added there.

| Users | Patients | Hospitals | Doctor listings | Appointments |
| ---: | ---: | ---: | ---: | ---: |
| 47 | 6 | 10 | 28 | 5 |

The original launcher remains unchanged. Its read-only check verified Resend configuration, local permissions and database connectivity. Run the following in PowerShell and open [MADEASI](http://localhost:5173).

```powershell
cd C:\mediqueue
.\start-madeasi.cmd
```

Use the mock configuration in [browser verification](BROWSER_TESTS.md) for tests. The QA database is retained for inspection.

## Decisions and next milestone

A previous family booking authorizes selection only. There is no automatic record merge, and identity discrepancies need authorized review. In-person permission and receipt confirmation are staff attestations. The print log records a request, and a downloaded copy requires private handling. No real printer, patient delivery or email was used.

An unused temporary password can remain valid indefinitely until changed or replaced. Decide an approved expiry and lost-credential procedure before a staffed rollout. No duration was assumed. The recommended next milestone is supervised front-desk acceptance with synthetic patients, including disputed identity, consent withdrawal, printer failure, replacement prescriptions and a post-departure reprint decision.

## Day 24 files

- [API_ENDPOINTS.md](../../API_ENDPOINTS.md)
- [DATABASE_MIGRATION_GUIDE.md](../../DATABASE_MIGRATION_GUIDE.md)
- [PROJECT_STATUS.md](../../PROJECT_STATUS.md)
- [README.md](../../README.md)
- [backend/src/main/java/com/mediqueue/controller/ReceptionController.java](../../backend/src/main/java/com/mediqueue/controller/ReceptionController.java)
- [backend/src/main/java/com/mediqueue/dto/AppointmentResponse.java](../../backend/src/main/java/com/mediqueue/dto/AppointmentResponse.java)
- [backend/src/main/java/com/mediqueue/repository/AppointmentRepository.java](../../backend/src/main/java/com/mediqueue/repository/AppointmentRepository.java)
- [backend/src/main/java/com/mediqueue/service/Consultations.java](../../backend/src/main/java/com/mediqueue/service/Consultations.java)
- [backend/src/main/java/com/mediqueue/service/PrescriptionPdf.java](../../backend/src/main/java/com/mediqueue/service/PrescriptionPdf.java)
- [backend/src/main/java/com/mediqueue/service/Prescriptions.java](../../backend/src/main/java/com/mediqueue/service/Prescriptions.java)
- [backend/src/main/java/com/mediqueue/service/Reception.java](../../backend/src/main/java/com/mediqueue/service/Reception.java)
- [backend/src/test/java/com/mediqueue/repository/CoreIdentityRepositoryIntegrationTest.java](../../backend/src/test/java/com/mediqueue/repository/CoreIdentityRepositoryIntegrationTest.java)
- [database/migrations/21_local_patient_handoff.sql](../../database/migrations/21_local_patient_handoff.sql)
- [docs/day-24/BROWSER_TESTS.md](../../docs/day-24/BROWSER_TESTS.md)
- [docs/day-24/REPORT.md](../../docs/day-24/REPORT.md)
- [docs/day-24/WORKFLOW.md](../../docs/day-24/WORKFLOW.md)
- [frontend/e2e/consultations.cjs](../../frontend/e2e/consultations.cjs)
- [frontend/e2e/doctor-applications.cjs](../../frontend/e2e/doctor-applications.cjs)
- [frontend/e2e/reception.cjs](../../frontend/e2e/reception.cjs)
- [frontend/src/account/Consultation.jsx](../../frontend/src/account/Consultation.jsx)
- [frontend/src/account/Prescriptions.jsx](../../frontend/src/account/Prescriptions.jsx)
- [frontend/src/account/reception.js](../../frontend/src/account/reception.js)
- [frontend/src/pages/DoctorVisit.jsx](../../frontend/src/pages/DoctorVisit.jsx)
- [frontend/src/pages/dashboards/DoctorDashboard.jsx](../../frontend/src/pages/dashboards/DoctorDashboard.jsx)
- [frontend/src/pages/dashboards/Reception.jsx](../../frontend/src/pages/dashboards/Reception.jsx)
- [frontend/tests/reception.test.mjs](../../frontend/tests/reception.test.mjs)

Synthetic browser artifacts are grouped in [onboarding](onboarding/), [consultations](consultations/), [prescriptions](prescriptions/) and [reception](reception/).

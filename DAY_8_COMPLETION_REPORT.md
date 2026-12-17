# MediQueue (MADEASI) V1.0 · Day 8 completion report

**16 December 2026 · Local integration passed · Docker blocked**

The core workflows are ready for a local demonstration with synthetic data. V1.0 release verification remains open until the Compose environment has been exercised. No external deployment or push was performed.

## Execution and results

Day 7 had verified the public page, protected redirect and login validation. Day 8 focused on authenticated workflows. Git was on `main` with existing edits, including security and environment configuration, frontend routing, the patient dashboard, documentation and Maven cache files. These changes were present before the Day 8 code edits.

PostgreSQL 17.11 accepted a connection to the original database. Regression and browser traffic used separate fresh databases on the local server. Both initialized from the schema and slot migration. All three applications passed local health checks. The [verification report](FINAL_VERIFICATION_REPORT.md) records the endpoints and cleanup.

| Check | Result |
| --- | --- |
| Initial backend regression on the current security configuration | 99/99 passed |
| Final backend regression including two new cases | 101/101 passed |
| Frontend lint, build and tests | Passed, 4/4 tests |
| FastAPI tests | 5/5 passed |
| **Final comparable total** | **110/110**, zero failed or skipped |
| Separate headless Chrome scenario | Passed all four roles and 40 layout checks |
| Docker | Static file checks passed. Compose runtime blocked. |

## Browser results

Each role used the rendered login form, loaded its dashboard, received an access restriction on an unrelated route, returned to its own dashboard and signed out. A protected route redirected to login after logout. No authentication or authorization controls were relaxed.

| Role | Verified in Chrome | Scope boundary |
| --- | --- | --- |
| Patient | Registration and profile, login, reload persistence, hospital search, doctor discovery, future slot booking, duplicate conflict, rescheduling, cancellation, rebooking a released slot, triage validation and live result, completion after reload | The conflict used two independent sessions for the same disposable patient. The database concurrency test ran separately. |
| Doctor | Dated OPD queue, no-show, start consultation, authorized patient summary, close workspace, complete appointment and closed-row controls | Clinical record submission and diagnostic ordering were outside this walkthrough. |
| Hospital admin | Pause and restore doctor availability, update bed count, create and toggle a service, view dated appointments and confirm the doctor's completion | Doctor signup and linking used authorized fixture APIs. This dashboard offers queue review and date filtering. It has no queue mutation controls. |
| System admin | Filter accounts, verify and unverify, deactivate and reactivate a doctor, review hospital capacity and status, inspect counts and filter audit events | The registry is read-only. Audit display used a seeded event. No independent infrastructure monitoring console was found in this dashboard. |

The expected anonymous 401, role-forbidden 403 and stale-slot 409 all passed. The browser scenario covers real React, Spring Boot, PostgreSQL and FastAPI processes. It does not mock authentication or inject a browser token.

## Responsive evidence

The eight states were login, registration, duplicate feedback, patient, doctor with consultation open, hospital admin, system admin and the long-address user directory. Each ran at all five sizes. Checks included navigation, menu toggles, forms, list rows, buttons, bounds, clipping and a minimum text-size check. Dashboard records render as cards and lists. Representative screenshots were inspected visually. Each link below opens a full-page capture at the indicated width.

| Viewport | Checks | Patient | Doctor | Hospital admin | System admin |
| --- | --- | --- | --- | --- | --- |
| 375 × 812 | 8/8 | [PNG](docs/screenshots/day-8/patient-375.png) | [PNG](docs/screenshots/day-8/doctor-375.png) | [PNG](docs/screenshots/day-8/hospital-375.png) | [PNG](docs/screenshots/day-8/admin-375.png) |
| 390 × 844 | 8/8 | [PNG](docs/screenshots/day-8/patient-390.png) | [PNG](docs/screenshots/day-8/doctor-390.png) | [PNG](docs/screenshots/day-8/hospital-390.png) | [PNG](docs/screenshots/day-8/admin-390.png) |
| 768 × 1024 | 8/8 | [PNG](docs/screenshots/day-8/patient-768.png) | [PNG](docs/screenshots/day-8/doctor-768.png) | [PNG](docs/screenshots/day-8/hospital-768.png) | [PNG](docs/screenshots/day-8/admin-768.png) |
| 1366 × 768 | 8/8 | [PNG](docs/screenshots/day-8/patient-1366.png) | [PNG](docs/screenshots/day-8/doctor-1366.png) | [PNG](docs/screenshots/day-8/hospital-1366.png) | [PNG](docs/screenshots/day-8/admin-1366.png) |
| 1920 × 1080 | 8/8 | [PNG](docs/screenshots/day-8/patient-1920.png) | [PNG](docs/screenshots/day-8/doctor-1920.png) | [PNG](docs/screenshots/day-8/hospital-1920.png) | [PNG](docs/screenshots/day-8/admin-1920.png) |

The [mobile duplicate-slot alert](docs/screenshots/day-8/conflict-390.png) is the 21st capture. Account email addresses and generated health IDs are masked.

## Defects and intermediate failures

1. Searching again for the current hospital cleared doctors. Keep the current list when the ID is unchanged, reset selections when no match exists and discard hidden consent targets.
2. Duplicate booking errors appeared above the mobile viewport and left the occupied time selected. The form now refreshes availability, clears that selection and shows an inline alert.
3. Lowercase age groups caused HTTP 400. The form now sends the three accepted values, preserves zero days and clears stale triage results.
4. Explicit nulls for missing queue estimates caused FastAPI HTTP 422 and a fallback. The backend client now omits unset fields. The final browser result confirmed live service use without fallback.
5. Closed appointments retained active controls and could be moved back into the queue. The doctor view hides those controls. The backend treats cancelled, completed and no-show appointments as closed and limits rescheduling to booked or waiting visits.
6. Long account addresses overflowed both phone widths. The admin dashboard and navigation now wrap them. The triage history also separates its model label on narrow screens.

The first Maven invocation stopped when PowerShell treated a JVM warning as an error. Logging stderr separately allowed the complete run. An early browser assertion expected BOOKED immediately after creation. The existing application initializes new visits as WAITING and sets BOOKED on reschedule. The test was corrected. All final executed checks passed.

## Changed files

- `backend/src/main/java/com/mediqueue/service/AiServiceClient.java`
- `backend/src/main/java/com/mediqueue/service/impl/AppointmentServiceImpl.java`
- `backend/src/test/java/com/mediqueue/service/AiTriageServiceAndClientTest.java`
- `backend/src/test/java/com/mediqueue/service/AppointmentWorkflowTest.java`
- `frontend/src/components/Navbar.jsx`
- `frontend/src/pages/dashboards/PatientDashboard.jsx`
- `frontend/src/pages/dashboards/DoctorDashboard.jsx`
- `frontend/src/pages/dashboards/SystemAdminDashboard.jsx`
- `frontend/e2e/day8.cjs` and the 21 PNG files linked above
- `README.md`, `PROJECT_STATUS.md`, `REMAINING_TASKS.md`, `TEST_REPORT.md`, `FINAL_VERIFICATION_REPORT.md` and `DAY_8_COMPLETION_REPORT.md`

Generated local logs, build output and test reports are excluded from this source list. The pre-existing Day 7 fixture and security configuration were left intact.

## Remaining blockers and Day 9

Docker CLI, Compose and a running engine were unavailable. The static YAML and referenced paths passed inspection. Container builds, isolated volume startup, networking, logs, container health, authentication, booking and AI integration in Compose remain unverified.

1. Confirm Docker engine and Compose v2 availability. Use a unique project and a new disposable volume.
2. Validate the Compose configuration, build, start, inspect logs and health, and check the migration and slot index.
3. Repeat login, authorization, booking, conflict and live triage through Nginx. Verify persistence across restart and clean only the test fixtures.
4. Update the release verdict. Keep real payments, notifications, webhooks, TLS, managed signing keys, monitoring and backup recovery separate from local sign-off.

See [Day 9 details](REMAINING_TASKS.md) and [repeatable test setup](TEST_REPORT.md).

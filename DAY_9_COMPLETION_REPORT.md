# Day 9 completion report · MADEASI V1.0

**17 December 2026 · Local Docker verification complete · External release on hold**

The Day 8 blocker is resolved. The local release candidate passed the four-role demonstration through Nginx and retained its synthetic records through a controlled restart. The [Day 10 checklist](REMAINING_TASKS.md) covers release acceptance, latency variability and production safeguards.

## Current build replay

On 17 December 2026 the [Day 9 procedure](INSTALLATION_GUIDE.md#b-prepare-an-isolated-verification-run) ran on the working tree based on `ee2a221`, including the subsequent staff provisioning and container changes. The isolated project was `mqday9-30c5c8360796`. No existing database or volume was reused.

**112/112 regression tests passed** with zero failures or skips. Maven ran 103 tests in 50.865 s, including concurrent booking and fractional slot validation. Four Node tests and five AI tests passed. Oxlint and the Vite production build passed.

Chrome 159.0.8154.59 completed all four roles and 40 layout checks, producing 21 local screenshots. Public signup rejected all four staff roles. The system administrator created the doctor and hospital administrator through the users API. The [access checks](SECURITY_VERIFICATION_REPORT.md) also passed.

The short run recorded [450 successful requests](docs/day-9-replay.csv) after warm-up. The maximum was 256.51 ms. The [separate 25-user burst](PERFORMANCE_TEST_REPORT.md) exceeded the provisional 300 ms p95 target. Keep release acceptance open.

The runner verified 28 appointments and 26 assessments before restart. Both sets of rows matched their pre-restart checksums and the user count remained four. Recovery took 43.19 s including polling. Queue access, login and live triage succeeded again. The cleanup check found zero rows across all 14 tables in each of the UI and regression databases. Only this project's four containers were stopped. The volume remains in place.

The sections below describe the original run. Its screenshots and timings are preserved.

## Original automated results

| Suite | Result | Execution |
| --- | ---: | --- |
| Backend | 102/102 | Maven in the Docker build stage on a separate PostgreSQL database. 40.920 s including build work. |
| Frontend | 4/4 | Node tests. Oxlint and Vite production build also passed. |
| AI service | 5/5 | Python 3.12 in the built runtime image with read-only tests. |
| **Total** | **111/111** | Zero failures, errors or skips. Day 8 had 110 tests. |
| Browser, separate | 1/1 | Chrome 159.0.8154.59, all four roles, 40/40 layout checks and 21 captures. |

The final backend count includes the concurrent slot test and a new regression for fractional seconds. Earlier runs, browser assertions, timings and layout checks are excluded from 111. An initial Maven launcher error supplied a mismatched disposable password and caused ten connection errors. After correcting the launcher, the baseline 101 backend tests passed. The new regression failed before the validation fix and all 102 passed afterwards.

## Browser evidence

| Role | Verified in the containerized application | Sample capture |
| --- | --- | --- |
| Patient | Registration, profile, sign-in and reload, search, booking, 409 recovery, reschedule, cancellation, reuse, live triage and completed visit | [Phone](docs/screenshots/day-9/patient-390.png) |
| Doctor | Dated queue, no-show, start consultation, authorized patient summary, completion and removal of closed-row controls | [Tablet](docs/screenshots/day-9/doctor-768.png) |
| Hospital administrator | Availability, bed capacity, service creation and toggle, queue review by date and completion after reload | [Laptop](docs/screenshots/day-9/hospital-1366.png) |
| System administrator | User filtering, verification, suspension and reactivation, hospital directory and seeded audit event filtering | [Desktop](docs/screenshots/day-9/admin-1920.png) |

Every role signed in through the form, encountered a restricted route, returned to its own dashboard and signed out. The runner checked redirection after logout, unexpected console and HTTP errors and page exceptions. Eight states ran at 375, 390, 768, 1366 and 1920 CSS pixels. [All 21 captures](docs/screenshots/day-9/) include the [mobile conflict message](docs/screenshots/day-9/conflict-390.png). These are headless Chrome viewports. No physical device or other browser engine was tested.

## Integrity, live integration and recovery

- Two sessions for one synthetic patient competed for the same slot. The second received 409 and the unavailable time disappeared. The independent two-transaction regression produced one committed row and one PostgreSQL 23505 rejection on `uq_active_doctor_appointment_slot`.
- The patient assessment passed through Nginx, Spring Boot and FastAPI. The UI displayed the critical test classification and disclaimer. `aiServiceAvailable=true` and `fallbackUsed=false` were asserted. Across three walkthroughs the AI service logged 81 assessment requests with HTTP 200. Clinical accuracy was outside scope.
- All four containers were healthy after recovery. The last restart took 41.74 s including polling. The appointment and assessment checksums matched, four accounts remained, and the queue, login and live assessment worked again. See [Docker and database evidence](DOCKER_VERIFICATION_REPORT.md).
- The [security checks](SECURITY_VERIFICATION_REPORT.md) included disabled sessions, denied role access, allowed and denied CORS preflights, restricted host bindings and log checks. No configured secret value matched the final service logs.
- The [final performance run](PERFORMANCE_TEST_REPORT.md) recorded 450 successful requests. The active queue p95 was 76.37 ms, booking 54.76 ms, profile 44.94 ms and live assessment 42.62 ms. An earlier three-row queue request reached 411.93 ms. Keep the latency acceptance decision open.

## Fixes and cleanup

1. Nginx returned HTTP 500 from an internal redirect cycle. The configured document root now points to the copied production build. The root, login and dashboard deep link returned 200 after rebuilding.
2. The service allowed fractional seconds on otherwise valid half-hour slots. Booking and rescheduling now reject them. Both API calls returned 400 for the off-grid time and the existing visit remained unchanged.
3. The Compose JDBC default now follows the selected database. New volumes support a separate non-superuser application role. Build inputs, published ports, readiness checks, headers and logging were tightened. See the [changelog](CHANGELOG.md).

The runner removed its synthetic fixtures. Independent counts across all 14 application tables returned zero rows in each test database. Only the Day 9 containers and network were removed. The named volume `mqday9-f62ac9bd_postgres_data` and local images remain. The Windows database listener on port 5432 retained its original process ID. No original database connection, volume deletion, prune, push or external deployment was performed.

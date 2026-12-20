# V1.0 final verification · 17 December 2026

[18 December 2026 local authentication verification](LOCAL_AUTHENTICATION.md) covers the upgraded original frontend and backend, isolated PostgreSQL browser checks, 174 passing automated tests, and verification of the preserved desktop database.

**Decision — proceed with a local synthetic demonstration. Hold external release.**

The Windows Docker Desktop stack passed the application, persistence and sustained load checks for the four-role demonstration. The [Day 10 report](DAY_10_COMPLETION_REPORT.md) covers the candidate, evidence and release limits.

| Evidence | Result |
| --- | --- |
| [Regression](TEST_REPORT.md) | 112/112 passed on the current build with no failures, errors or skips. |
| [Compose](DOCKER_VERIFICATION_REPORT.md) | Four locally built services passed health checks. [Restore and rollback](docs/day-10/mqday10-1455392be987/restore.txt) passed on the isolated copy. |
| [Chrome](docs/day-10/mqday10-1455392be987/browser.txt) | Four dashboards, access restrictions, registration, logout, appointment lifecycle, queue controls, live triage, 40 responsive checks and [21 captures](docs/screenshots/mqday10-1455392be987/). |
| [Security](SECURITY_VERIFICATION_REPORT.md) | Tested authentication, disabled accounts, authorization, CORS, headers and isolation passed. Independent review remains open. |
| [Performance](PERFORMANCE_TEST_REPORT.md) | The 450-request comparison passed. The optimized build served 28,139 requests in five minutes with 25 users, zero errors and 23.91 ms p95. |

The [Day 10 checklist](REMAINING_TASKS.md) separates local release work from production readiness. No external deployment, GitHub push or real patient testing was performed.

<details>
<summary>Historical Day 8 snapshot</summary>

# MADEASI / MediQueue V1.0 verification verdict

**16 December 2026 · Day 8**

**Local test scope passed. Container and production sign-off remain open.**

The [test report](TEST_REPORT.md) documents the commands, 110 passing regression tests and a separate four-role browser run. The [Day 8 report](DAY_8_COMPLETION_REPORT.md) links to the screenshots and records the changes.

## Local evidence

| Boundary | Result |
| --- | --- |
| Existing database | Read-only connectivity check succeeded against `mediqueue_db` on PostgreSQL 17.11 before and after testing. |
| Disposable PostgreSQL | Both empty databases initialized from the project schema and migration. The active-slot index already existed in the fresh schema and the idempotent migration completed safely. Hibernate validated the schema. |
| Services | Vite root HTTP 200 on 5173, Spring Boot actuator health HTTP 200 with UP on 8080, FastAPI health HTTP 200 with ok on 8000. |
| Authentication | Anonymous API access returned 401. A doctor received 403 on the audit API. All four dashboards accepted valid credentials and restricted another role's route. |
| Booking | Two simultaneous backend transactions produced one booking. Two browser sessions competing for the same slot produced one booking and one visible 409 conflict. Rescheduling, cancellation, slot reuse, no-show and completion passed. |
| AI | A live browser request reached FastAPI through Vite and Spring Boot. An omitted queue estimate used the service default. The result displayed the service indicator, critical test classification and disclaimer. |
| Browser | Chrome 158.0.8127.108, 40 layout checks and 21 PNGs. The test uses loopback traffic, generated identities and masked account details. |
| Cleanup | All 14 public tables in each Day 8 database contained zero records. The two disposable databases were removed and the three test processes stopped. The pre-existing PostgreSQL service remained running. |

## Verification limits

The browser used Vite and the locally restored Python 3.13 environment. The production frontend bundle compiled. Nginx routing and the Python 3.12 container remain untested. The responsive checks used CSS viewport sizes in headless Chrome. They are not physical-device, cross-browser or accessibility certification.

Docker CLI and standalone Compose were absent from PATH, the usual Docker Desktop executable and engine pipe were absent, and no Docker service was found. A local SnakeYAML parse found all four services, three Dockerfiles and both SQL mount sources. Compose interpolation and schema validation, image builds, volume initialization, runtime health, logs, networking and in-container workflows could not run. Existing volumes were untouched.

Audit display was tested with a seeded synthetic event. Automatic audit generation for every action, payment settlement, outbound messages, webhooks, clinical accuracy and production operations remain outside the verified scope. See [remaining work](REMAINING_TASKS.md).

<details>
<summary>Archived Day 7 snapshot from before these checks</summary>

# MADEASI / MediQueue — Final Verification Report

**Verification date:** 2026-12-16  
**Scope:** Local PostgreSQL, schema/migration validation, backend regression, concurrent booking, and authenticated API E2E.  
**Verdict:** **Database-backed backend verification passed.** The verified local database is suitable for the tested application flows. Docker/Compose and browser-rendered frontend E2E remain outside this local run because those executables are unavailable.

## Actual Results

| Check | Result | Evidence |
| --- | --- | --- |
| PostgreSQL connectivity | PASS | Spring Boot HikariCP authenticated to `jdbc:postgresql://localhost:5432/mediqueue_db`; PostgreSQL 17.11, `READ_COMMITTED`. |
| Schema / JPA validation | PASS | `spring.jpa.hibernate.ddl-auto=validate` completed during the live Spring Boot contexts. All five repository/application integration suites exercised inserts, queries, updates, and deletes. |
| Existing migration | FIXED AND VERIFIED | The existing database was missing `uq_active_doctor_appointment_slot`. Applied the idempotent `02_active_appointment_slot_index.sql` statement locally through the PostgreSQL JDBC driver, then verified the index exists. |
| Eight database integration tests | PASS, 8/8 | `AuthAndRbacIntegrationTest` (1), `MediQueueBackendApplicationTests` (1), `ClinicalQueueRepositoryIntegrationTest` (2), `CoreIdentityRepositoryIntegrationTest` (3), and `GovernanceNotificationRepositoryIntegrationTest` (1). |
| Requested original backend suite | PASS, 97/97 | `mvn.cmd test` completed with 0 failures, errors, or skips after `DB_PASSWORD` was configured. |
| Final backend regression | PASS, 99/99 | Re-ran the full suite after adding the two live verification tests; 0 failures, errors, or skips. |
| Concurrent booking prevention | PASS | Two simultaneous service transactions requested the same active doctor/date/time slot with different token numbers. One persisted; PostgreSQL rejected the other with `SQLState 23505` on `uq_active_doctor_appointment_slot`; exactly one appointment remained. |
| Authenticated four-role API E2E | PASS | A real random-port Tomcat server and PostgreSQL verified registration/login/JWT `/me` for PATIENT, DOCTOR, and HOSPITAL_ADMIN, patient-profile creation, hospital creation, doctor provisioning/profile access, plus SYSTEM_ADMIN login and user-list access. Test records were cleaned up. |

## Defect Found and Fixed

The migration SQL was present in the repository and mounted by Compose for new volumes, but had not been applied to this already-existing local database. This left active appointment slots without the intended database-level uniqueness guard. The local migration was applied successfully and the new `ConcurrentAppointmentBookingIntegrationTest` prevents this regression from going unnoticed in a configured test database.

## Added Verification Coverage

- `backend/src/test/java/com/mediqueue/integration/ConcurrentAppointmentBookingIntegrationTest.java`
- `backend/src/test/java/com/mediqueue/integration/AuthenticatedRoleE2EIntegrationTest.java`

Both tests use the configured local PostgreSQL database. The E2E test performs real HTTP calls to a random-port Spring Boot server; it does not use mocked MVC requests.

## Local Limitations

- Docker/Compose and browser executables are not available in this session, so Compose startup and rendered React browser interaction were not run.
- Previous frontend lint/build/Node tests and FastAPI tests remain recorded as passing on 2026-12-15; they were not changed by this database-focused verification.
- No credentials were printed, written to project files, pushed, or otherwise exposed.

## Day 7 Addendum — AI Restoration and Frontend Browser Smoke (2026-12-16)

### Verified

- The previous AI-service environment was broken because its `pyvenv.cfg` referenced a missing user-installed CPython 3.12 executable. `py -0p` confirmed that no Python interpreter was registered.
- The environment was safely rebuilt in `ai-service/.venv` with the locally available pgAdmin CPython 3.13 distribution and its bundled `virtualenv`; project requirements were installed without changing `requirements.txt`.
- FastAPI started on `127.0.0.1:8000`; health, direct triage, all 5 service tests, and the complete Spring Boot-to-FastAPI triage path passed.
- A confirmed frontend integration defect was fixed. The client had hardcoded `http://localhost:8080/api` as its fallback base URL, while the rendered app was tested at `http://127.0.0.1:5173`. That origin mismatch caused browser login to fail as `Failed to fetch`. The fallback and sample environment value now use the already-configured relative `/api` proxy.
- After the fix, the rendered browser reached the backend for invalid credentials and showed the actual `403` result. Protected-route redirect and empty-field validation also passed.
- Fresh frontend lint/build/4 tests and backend 99 tests passed.

### Not Yet Verified in a Rendered Browser

- Signed-in PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN dashboards and workflows.
- Appointment lifecycle, duplicate-booking UI feedback, logout/session persistence, responsive viewports, browser-console/network review, and durable screenshots.

No claim of completion is made for those items. Details and the follow-up checklist are in `DAY_7_COMPLETION_REPORT.md`.

</details>

</details>

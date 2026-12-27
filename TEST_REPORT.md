# MADEASI V1.1 · Day 28.1 verification · 27 December 2026

### Scheduled appointment cards

The [latest run](docs/day-28.1/scheduled/test-results.txt) passed **292 automated tests** across Maven (222), Node (65) and FastAPI (5). Lint and the production build passed. The extended queue, reception API and Chrome, doctor, family, records and laboratory journeys passed. Both real future visits appeared in the original signed-in dashboard. The [report](docs/day-28.1/REPORT.md) distinguishes read-only verification from the simulated rollover and synthetic browser captures.

### Initial queue release

| Suite | Result |
|---|---|
| Maven offline, 52 classes including both account IT classes | 220 passed, zero failures, errors or skips |
| Frontend Node | 62 passed, zero failures or skips |
| FastAPI unittest discovery | 5 passed |
| oxlint and accounts production build | Clean, 2,274 modules transformed |
| Reception API and Chrome workflows | Passed, including access boundaries, races, recovery, walk-ins, PDF handoff and manual policy review |
| Days 25, 26, 27 and 28 Chrome workflows | Passed, including assigned patient, family permissions, prescriptions, records, date and report follow-ups, lab verification and release |
| Day 28.1 API and Chrome workflow | Passed twice with six completed visits. Final run also verified the live policy change and all three patient viewport bounds. |

The three automated suites total **287 passed**. Browser journeys are counted separately. Tests used schema-only copies, synthetic records and mock email. The final queue database checks found zero duplicate daily tokens, duplicate consultation sessions or payments. The two databases created for this run were removed.

An additional historical `login-navigation.cjs` check exited 1 on the old exact staff tab name. A disposable copy changing only that name to “Doctor / Admin / Reception” passed the original navigation and routing assertions at all tested widths. The original script and login screen remain unchanged. The family run logged a proxy connection reset after its final assertion and exited 0.

See the [Day 28.1 report and screenshots](docs/day-28.1/REPORT.md) and [suite evidence](docs/day-28.1/test-results.txt).

# MADEASI V1.1 · Day 28 verification · 26 December 2026

| Suite | Result |
|---|---|
| Spring Boot on isolated PostgreSQL, including explicit account integration tests | 208 passed, 0 failures, 0 errors, 0 skipped |
| Frontend Node tests | 57 passed, 0 failed, 0 skipped |
| FastAPI | 5 passed |
| oxlint and Vite production build | Clean lint and successful build |
| Chrome | Day 25 checkup, Day 26 family, Day 27/27.1 records and Day 28 diagnostic journeys passed |

The [Day 28 verification report](docs/day-28/REPORT.md) includes acceptance results, local-only setup, the Day 7 fixture distinction, simulated multi-day turnaround, concurrent release, family and walk-in coverage, permissions and screenshots. [Suite evidence](docs/day-28/test-results.txt) lists the class counts and browser checks.

# MADEASI V1.1 · Day 27.1 verification · 25 December 2026

All automated and browser end-to-end suites passed on the integrated Day 27.1 build with zero QR references:

| Suite | Passed | Evidence |
|---|---:|---|
| Backend Maven + Postgres IT | 203 | `.\mvnw.cmd -o test -Dtest=!Day7BrowserFixtureIntegration` against PostgreSQL `madeasi_maven_qa_271` |
| Frontend Node tests + lint + build | 52 | `oxlint` (0 warnings/errors on 89 files), `vite build` (`VITE_ACCOUNTS=true`, `VITE_BETA=false`, 2,264 modules), `node --test tests/*.mjs` (52/52) |
| FastAPI AI service | 5 | `unittest discover -s tests -p "test_*.py" -v` (5/5) |
| Browser & API E2E (`day27-health-records-followup.cjs`, `doctor-checkup-first.cjs`, `family-booking.cjs`) | Pass | Verified 4-tab My Health Records UI, independent My Prescriptions tab + empty state + PDF download, DOB age formatting, family consent isolation, follow-up booking/checkup lifecycle, and Day 25/26 regressions (see [Day 27.1 report](docs/day-27.1/REPORT.md)) |

# MADEASI V1.1 · Day 27 regression · 25 December 2026

All automated and browser end-to-end suites passed on the integrated Day 27 build with zero QR references:

| Suite | Passed | Evidence |
|---|---:|---|
| Backend Maven + Postgres IT | 203 | `.\mvnw.cmd -o test -Dtest=!Day7BrowserFixtureIntegration` against PostgreSQL `madeasi_maven_qa_27` (includes [FollowUpControllerTest](backend/src/test/java/com/mediqueue/controller/FollowUpControllerTest.java) & [FollowUpServiceTest](backend/src/test/java/com/mediqueue/service/FollowUpServiceTest.java)) |
| Frontend Node tests + lint + build | 51 | `oxlint` (0 warnings/errors on 89 files), `vite build` (2,264 modules), `node --test tests/*.mjs` (51/51) |
| FastAPI AI service | 5 | `unittest discover -s tests -p "test_*.py" -v` (5/5) |
| Browser & API E2E (`day27-health-records-followup.cjs`, `doctor-checkup-first.cjs`, `family-booking.cjs`) | Pass | Verified Day 27 Doctor follow-up recommendation, unified My Health Records + PDF download, family health-record consent isolation (`403` vs granted), pre-filled Book Follow-up flow, Reception `Follow-up Visit` badge + check-in, Doctor previous-consultation context + `COMPLETED` lifecycle, plus Day 25 Doctor Checkup-First and Day 26 Family Booking live Chrome & WebSocket suites (see [Day 27 report](docs/day-27/REPORT.md)) |

# MADEASI V1.1 · Day 26 regression · 25 December 2026

All automated and browser end-to-end suites passed on the integrated Day 26 build with zero QR references:

| Suite | Passed | Evidence |
|---|---:|---|
| Backend Maven + Postgres IT | 199 | `.\mvnw.cmd -o test -Dtest=!Day7BrowserFixtureIntegration` against PostgreSQL `madeasi_maven_qa_26` (includes [FamilyMemberControllerTest](backend/src/test/java/com/mediqueue/controller/FamilyMemberControllerTest.java) & [CheckupWorkspaceControllerTest](backend/src/test/java/com/mediqueue/controller/CheckupWorkspaceControllerTest.java)) |
| Frontend Node tests + lint + build | 50 | `oxlint` (0 errors on 86 files), `vite build` (2,263 modules), `node --test tests/*.mjs` (50/50) |
| FastAPI AI service | 5 | `unittest discover -s tests -v` (5/5) |
| Browser & API E2E (`family-booking.cjs`, `doctor-checkup-first.cjs`, `reception.cjs`) | Pass | Verified Day 26 family linking/approval/unlinked dependents, independent arrival, doctor checkup isolation, consent grant/revoke, cross-account concurrent booking `409`, plus Day 25 Doctor Checkup-First WebSocket and Day 24 Reception API/Chrome suites (see [Day 26 report](docs/day-26/REPORT.md)) |

# MADEASI V1.0.0 · Day 10 regression

The optimized build retained **112/112** on 17 December 2026. The original [Day 9 replay](DAY_9_COMPLETION_REPORT.md) is the comparison baseline.

| Suite | Passed | Evidence |
|---|---:|---|
| Backend | 103 | [Maven summary](docs/day-10/mqday10-1455392be987/maven.txt) including concurrent slot contention and SQLSTATE 23505 |
| Frontend | 4 | [Node tests, Oxlint and production build](docs/day-10/mqday10-1455392be987/frontend.txt) |
| AI | 5 | [Offline runtime image tests](docs/day-10/mqday10-1455392be987/ai.txt) |

The first Maven run had one failure after queue authorization moved into the shared helper. The controller test used a mock with no response for the new method. Its fixture now explicitly allows the requested doctor and hospital pair. The entire suite passed after that test change. The real access service and HTTP suite independently check wrong-role and wrong-hospital requests.

Browser, recovery, security and timing checks are counted separately in the [Day 10 report](DAY_10_COMPLETION_REPORT.md). For a new verification run follow the [installation guide](INSTALLATION_GUIDE.md). The Vite and host database steps below are historical.

# MADEASI / MediQueue Day 8 test report

**16 December 2026 · Local Windows runs · PostgreSQL 17.11**

| Suite | Final result | Evidence |
| --- | --- | --- |
| Backend | 101/101 | Maven Surefire, zero failures, errors or skips |
| Frontend | 4/4 | Node test runner, zero failures or skips |
| AI service | 5/5 | Python unittest in the restored 3.13 virtual environment |
| **Comparable regression total** | **110/110** | Original 108 plus two backend regressions |
| UI integration | 1/1 | [Playwright workflow](frontend/e2e/day8.cjs) with four authenticated roles, two competing sessions and real services |
| Layout checks within that workflow | 40/40 | Eight states at five CSS viewport sizes |
| Frontend lint and build | Both passed | oxlint exit 0 and Vite production build, 2,209 modules transformed |
| Compose runtime | Blocked | Docker client, Compose and engine unavailable |

The initial Day 8 run of all 99 existing backend tests passed after separating JVM warnings from PowerShell errors. The final run added `patientFormOmitsUnsetQueueFieldsAndKeepsZeroDuration` and `closedAppointmentsCannotReenterTheQueue`. Earlier runs, nested assertions and layout checks are excluded from the 110 total.

## Coverage and observations

- The eight existing PostgreSQL tests passed, as did the authenticated four-role HTTP and concurrent booking tests. Both the concurrency case and a browser conflict were exercised. The browser received HTTP 409 on a stale selection, removed the occupied slot and displayed the recovery message.
- Spring Security tests covered JWT identity, missing or invalid credentials, and disallowed roles. The live proxy returned 401 for anonymous identity access and 403 for a doctor requesting system audit data. Each signed-in role saw a restricted page on another role's route.
- The browser used a real patient registration and received a live critical test result, warning and disclaimer. FastAPI logged HTTP 200. The browser asserted service availability and no fallback. Python tests also exercised health, moderate urgency, invalid input and timeout behavior.
- The final browser run found no unexpected HTTP errors, page exceptions or console errors. The expected 409 was handled explicitly. [Day 8 evidence](DAY_8_COMPLETION_REPORT.md) records intermediate failures and remaining limits.
- Local Maven output is in `.verification-logs/day8-initial2.log` and `.verification-logs/day8-final.log`. Generated logs and Surefire artifacts stay local. Stale fixture XML from Day 7 is outside the Maven totals.

## Repeating the tests

Use Java 25, Maven, Node 24, PostgreSQL 17 and the AI virtual environment. Provision two fresh, empty local test databases and initialize each with [the schema](database/schema/01_madeasi_core_schema.sql) followed by [the slot migration](database/migrations/02_active_appointment_slot_index.sql). Set the database user, password and an ephemeral JWT secret in the service environment. Keep credentials out of command arguments and reports.

1. In a backend shell, point `DB_URL` at the regression database. Run `mvn.cmd -o test` from `backend` with the populated Maven cache. Day 8 used `C:\mediqueue\.m2\repository`.
2. In `frontend`, run `npm.cmd run lint`, `npm.cmd run build` and `node --test tests/*.test.mjs`. In `ai-service`, run `.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v`.
3. In a separate backend shell, point `DB_URL` at the empty browser database. Its name must match `mq_d8_ui_` followed by 6 to 16 lowercase hex digits. Set `SERVER_ADDRESS=127.0.0.1` and `AI_SERVICE_URL=http://127.0.0.1:8000`. Start `mvn.cmd -o spring-boot:run` on 8080. Start the two other processes from their own directories with `npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort` and `.\.venv\Scripts\python.exe -B -m uvicorn app.main:app --host 127.0.0.1 --port 8000`.
4. Use installed Chrome plus Node-resolvable Playwright 1.62.1 and bcryptjs 2.4.3. Day 8 used existing local modules via `NODE_PATH`. The frontend package does not install them. Set `E2E_DB` to the browser database name, `PSQL` to the local psql executable if outside PATH, and supply `DB_USERNAME` and `DB_PASSWORD` through the environment. The runner uses PostgreSQL at 127.0.0.1 port 5432. From the repository root run `node frontend/e2e/day8.cjs`.
5. The runner seeds a disposable privileged identity and audit row only in an empty fixture database, verifies the API connection through login, and cleans its scoped records in a finally block. Verify cleanup, stop the test processes, and remove only databases created for the run. Screenshots are replaced on subsequent runs.

<details>
<summary>Archived Day 7 snapshot from before these checks</summary>

# MADEASI / MediQueue — Test Verification Report

**Updated:** 2026-12-16  
**Scope:** Local backend, live PostgreSQL integration, AI-service restoration, frontend regression, and rendered-browser smoke verification.

## Current Results

| Suite / check | Result | Count / evidence |
| --- | --- | --- |
| Existing backend suite | PASS | 97/97; 0 failures, errors, or skips. |
| Final backend suite | PASS | 99/99; includes the original 97 tests plus two new live verification tests. |
| PostgreSQL integration suites | PASS | 8/8 across five suites: application context, auth/RBAC, core identity, clinical queue, and governance/notification persistence. |
| Hibernate schema validation | PASS | Live contexts connected to PostgreSQL 17.11 and completed `ddl-auto=validate`. |
| Migration validation | PASS | `uq_active_doctor_appointment_slot` was absent initially, applied from the idempotent migration, and then confirmed by the concurrency integration test. |
| Concurrent booking | PASS | Two simultaneous same-slot service transactions yielded exactly one committed appointment and one PostgreSQL `23505` unique-constraint rejection. |
| Four-role authenticated API E2E | PASS | PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN authenticated with JWTs against real random-port Tomcat + PostgreSQL and completed role-authorized flows. |
| Fresh frontend lint | PASS | `npm.cmd run lint` completed with oxlint exit code 0. |
| Fresh frontend production build | PASS | `npm.cmd run build` completed successfully (2209 modules transformed). |
| Fresh frontend Node tests | PASS, 4/4 | `authClient.test.mjs` and `dashboardService.test.mjs` passed. |
| Restored FastAPI tests | PASS, 5/5 | `python -m unittest discover -s tests -v` passed in the rebuilt isolated environment. |
| FastAPI health and triage smoke | PASS | `GET /health` returned `{"status":"ok"}`; a critical synthetic symptom request returned `CRITICAL` routing, escalation guidance, and a non-diagnosis disclaimer. |
| Spring Boot → FastAPI integration | PASS | A synthetic patient assessment through `/api/v1/ai-triage/assess` returned `aiServiceAvailable=true`, `fallbackUsed=false`, and the safety disclaimer. |
| Rendered browser unauthenticated smoke | PASS | Home page loaded; `/dashboard` redirected to `/login`; empty required login inputs were blocked; invalid credentials reached the backend and produced a 403 response. |
| Fresh backend regression | PASS, 99/99 | Maven Surefire reports: 99 tests, 0 failures, 0 errors, 0 skipped. |

## Commands Used

```powershell
cd C:\mediqueue\backend
$env:MAVEN_OPTS = '-Dmaven.repo.local=C:\mediqueue\.m2\repository'
$env:JWT_SECRET = '<local verification value>'
mvn.cmd test
```

The database password was supplied only through the existing environment variable and was not written to a command, source file, report, or log.

## Prior Independent Checks

The frontend lint/build/4 Node tests and AI-service 5 tests were rerun on 2026-12-16 during Day 7. Authenticated browser role workflows are pending and must not be inferred from API E2E results.

</details>

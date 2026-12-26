# MADEASI V1.1 · Day 28

26 December 2026 · Local application · Internal laboratory and diagnostic testing

## How to use the workflow

1. In **Hospital Administration → Laboratory Management**, enter the laboratory name, location, contact and hours. Enable the service. Add the hospital's tests with their categories, instructions, turnaround in minutes and sample requirements. The operations summary counts pending, processing, completed and delayed tests. New installations start unconfigured.
2. Create technician accounts and distribute each temporary password privately. The password is shown once, expires in 24 hours and must be replaced on first login. Confirm a verifier's professional eligibility independently before granting verification access. An author and a different eligible verifier are needed to release a report.
3. Reception uses the existing booking, identity check, arrival, token and Call Next workflow. In the clinical workspace, search **Recommend Diagnostic Tests**, choose one or more tests, record a clinical reason, priority and optional preparation instructions. The original appointment determines the patient, Health ID, doctor and hospital, including when someone else booked the visit.
4. Choose no review, date-based review, or review after selected reports. Completing the consultation commits clinical findings, optional prescription, orders and recommendation in the existing transaction. The receptionist receives the usual notification and can confirm departure. The doctor returns to the waiting screen. The laboratory never owns the doctor queue.
5. At **Laboratory**, locate the request by code, Health ID, patient name, visit number or registered phone. Confirm the patient in person and enter the Health ID. Each test progresses independently. Walk-ins use their existing patient identity.
6. Save structured observations, units and reference ranges as supplied by staff. Attach optional static PDFs or supported images. Submit to a separate verifier, who can return the report with a reason or verify it and then release it. A revision starts a new draft and requires another review. Previous releases remain available.
7. In **My Health Records → Lab Reports**, review recommendations, progress, estimates and released versions. Open, download or print a report, then choose **Book Follow-up** when eligible. Authorized family records reuse all five tabs. Booking carries the actual patient, previous visit, test references, reason, original doctor and hospital. Choose an available slot or another eligible doctor at the same hospital.
8. The follow-up uses the existing queue. During the active visit, open **Authorized Medical History** after consent to read the previous clinical summary, prescriptions, pending requests and released versions. Record the clinical interpretation and current treatment in the new consultation. Completion closes the booked recommendation.

## Processing, estimates and exceptions

| Step | Transition or control |
|---|---|
| Request | RECOMMENDED → REGISTERED after identity confirmation |
| Specimen | REGISTERED → SAMPLE_COLLECTED → IN_PROGRESS |
| Imaging or procedure | REGISTERED → IN_PROGRESS |
| Review | IN_PROGRESS → AWAITING_VERIFICATION → REPORT_AVAILABLE. Return for correction reopens preparation. |
| Cancellation | Requires a reason before submission or after return. Released records cannot be cancelled. |
| Delay | Independent flag. A 30-second scheduler claims expired estimates once, preserving status and recording a delay event. An estimate change starts a new window. |
| Escalation | An authorized verifier flags a verified result and records why. Contact the clinician directly under hospital protocol, record the communication, then obtain clinician acknowledgement. The alert alone does not document contact. |

Estimates use the catalog snapshot at order time. Registration, collection and procedure start update them from actual timestamps. Staff can revise a local time or duration, with a reason when delayed. PostgreSQL stores timezone-aware timestamps and the UI renders IST. A delay neither cancels a test nor releases a draft.

Date-based reviews retain the synchronized date and day count with persisted recommendation, three-day, one-day, due-today and overdue reminders. Report reviews start in WAITING_FOR_REPORT. A request-level row lock serializes release and review decisions. Only a successful transition to RECOMMENDED generates the ready notice. Optional tests do not gate booking. The effective date is the earlier of an explicit deadline and a clinician-provided interval from release, or remains empty if neither exists. Waiting recommendations are excluded from date reminders. An ordering doctor can revise requirements or request earlier review. Urgent escalation also enables earlier review. Ordinary appointments remain available. Booking and consultation completion move the recommendation to BOOKED and COMPLETED respectively.

## Security and persistence

- [Migration 24](../../database/migrations/24_local_laboratory.sql) adds laboratory configuration, staff, catalog, requests, tests, report versions with structured observations, protected attachments, an event ledger, escalations and follow-up dependencies. See the [migration guide](../../DATABASE_MIGRATION_GUIDE.md).
- [REST contracts](../../API_ENDPOINTS.md) describe the new `/api/v1/lab` endpoints and clinical note fields. Administration returns operational data only. Reception receives request identifiers, location and visit status without findings.
- LAB_TECHNICIAN is separate from the historical LAB_STAFF role. The application uses BCrypt, existing recovery and a database session version. Suspension invalidates existing JWTs, revokes reset links and disconnects staff sockets. Reactivation does not restore prior tokens.
- Every report and file read checks the current user and scope. Self and family access are separate. Family access requires the existing medical consent or verified minor guardian conditions. Doctor access requires a live assigned consultation and valid history authorization. In-person history for accountless patients stays limited to the visit hospital.
- Files are held in PostgreSQL under generated UUIDs. Each version accepts up to five attachments of 5 MiB each. The existing validator checks names, content, media types, static PDF structure and image dimensions, and re-encodes images. Released summaries are generated in memory with PDFBox. No public report URL exists.
- Audit entries and laboratory events record actions, staff, timestamps, estimates and version references. Persisted notifications use generic wording. WebSocket messages contain a refresh signal only. Optional email is attempted after the laboratory transaction commits.

## Verification

The QA databases were schema-only copies with synthetic records, PostgreSQL 17 and mock email. The browser tests used local Chrome and the built accounts frontend, with the API and STOMP proxy bound to the disposable backend. The baseline Day 27.1 browser journey passed before feature changes. Migration 24 was applied twice in QA.

| Suite | Result | Coverage |
|---|---:|---|
| Maven, 51 test classes | 208 passed | Default tests plus AccountEmailIT and LocalAccountsIT. Includes 5 new laboratory unit tests. |
| Frontend Node | 57 passed | Includes 5 laboratory tests for routing, filters, status grouping, requests and follow-up selection. |
| FastAPI | 5 passed | Existing service and HTTP contract tests. |
| Frontend lint and build | Passed | oxlint clean. Vite transformed 2,271 modules. |
| [Day 25](../../frontend/e2e/doctor-checkup-first.cjs) | Passed | Checkup-first dashboard, consent and live queue |
| [Day 26](../../frontend/e2e/family-booking.cjs) | Passed | Family booking, independent arrival, consent and withdrawal |
| [Day 27 and 27.1](../../frontend/e2e/day27-health-records-followup.cjs) | Passed | Consultation history, age, independent prescription tab, no-prescription visit, PDF and date-based follow-up |
| [Day 28](../../frontend/e2e/day28-lab.cjs) | Passed | API and browser acceptance journey with real authorization and database assertions |

[Class counts and browser output](test-results.txt) cover all suites. The final Vite preview logged a WebSocket connection reset at the time the temporary admin tab closed. The other sessions continued, live updates and all acceptance assertions passed, and each of the four browser processes exited successfully. The preceding Day 28 run also passed without the proxy warning.

There were no skipped automated test cases. Day7BrowserFixtureIntegration is a provisioning and deletion utility that requires explicit synthetic credentials and a mode. It is outside the test suites and was not invoked. A beta-only feedback cleanup task initially reported a missing table on the schema-only local database. A disposable feedback fixture was added to the Maven QA database for the final run. No beta migration was applied to the original application.

### Acceptance evidence

| Journey | Observed outcome |
|---|---|
| Administration and security | Created staff, required first-login change, denied verification without a checked qualification, disabled lab access, suspended and reactivated a technician. Old JWTs stayed rejected. Cross-hospital changes and reads were denied. |
| Booking through consultation | Reception verified arrival, issued a token and called the patient. The doctor chose three tests, two required, and issued a prescription. A repeated completion created no duplicate. The waiting screen and reception handoff appeared before lab processing. |
| Verification and release | Rejected the wrong Health ID, invalid transitions, malformed files, unauthorized role reads and an unverified download. Accepted an image and static PDF. Exercised return, resubmission, verification and separate release. |
| Delay and multiple reports | First release was readable at one of two required reports. A multi-day estimate was checked and an elapsed estimate simulated in QA. The scheduled delay notice appeared once. The revised estimate appeared for the patient. No pending overdue reminder was created. |
| Booking and revision | Second required release opened booking with an optional test still pending. A new version preserved the prior release and did not duplicate readiness. An authenticated PDF downloaded. Same-day booking used the original queue. |
| Doctor review | Denied access before consent and after completion. Authorized access showed report observations and prior diagnosis. The new interpretation, two consultations, original prescription and both report versions were retained. |
| Family and concurrency | Owner records excluded the relative. Consent enabled family views and download, then withdrawal blocked access. Cancelling one required test prompted review. The doctor changed requirements. Two concurrent releases of the remaining report produced one success and one rejection. The booking was linked to the relative. |
| Urgent and earlier review | Technician-only flagging and premature acknowledgement were denied. A verifier flagged a verified result, documented contact and obtained doctor acknowledgement. Earlier review became available while other work stayed pending. |
| Walk-in | An adult without an account completed laboratory processing and release. No login or follow-up was created. An unrelated patient could not retrieve the report. |

### Screenshots from synthetic QA

| View | Desktop | Tablet | Mobile |
|---|---|---|---|
| Laboratory | [1280](laboratory-desktop.png) | [820](laboratory-tablet.png) | [390](laboratory-mobile.png) |
| My Health Records | [1280](records-desktop.png) | [820](records-tablet.png) | [390](records-mobile.png) |

Additional captures show [administration](admin-lab.png), [ordering](doctor-orders.png), [waiting for reports](records-waiting.png), [verification](verification-desktop.png), [booking](booking-followup-prefilled-desktop.png), [reception](reception-followup-badge-desktop.png) and [clinical review](doctor-review.png). The browser tests check horizontal overflow before capture.

### Reproduction

Use fresh, isolated, fully migrated PostgreSQL QA databases with pgcrypto, mock mail, the local profile and development mail explicitly enabled. Keep DB_URL, DB_PASSWORD and JWT_SECRET local. Build with VITE_ACCOUNTS=true and VITE_BETA=false. Set RECEPTION_QA_DB to the isolated database name, QA_BACKEND_PORT to its backend port and make Playwright and Chrome available. The scripts bind 127.0.0.1:5173 sequentially and write screenshots relative to the working directory.

- Backend from `backend` — `mvn.cmd -o "-Dmaven.repo.local=C:\mediqueue\.m2\repository" -B test "-Dtest=*Test,*Tests,*IT"`
- Frontend from `frontend` — `npm.cmd run lint`, `npm.cmd run build`, `node --test tests/*.mjs`
- AI from `ai-service` — `.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_*.py" -v`
- Browser from an evidence directory — run each linked CJS suite with Node, one at a time.

## Restoration and remaining issues

Migration 24 was applied to the original mediqueue_db. Aggregate row counts for users, patients, appointments, consultation sessions, health records, prescription versions and follow-ups matched before migration, after migration and after the restart. There were zero laboratory requests in the original database. No original account or patient record was used as a test fixture.

The three Day 28 databases (madeasi_records_qa_280126, madeasi_maven_qa_280126 and madeasi_reception_qa_280126) were removed. The pre-existing QA database was preserved. The unchanged start-madeasi.cmd launcher exited successfully with the original protected mail configuration. Chrome loaded the login form at http://localhost:5173 without page errors. Spring Boot returned UP on 8080, FastAPI returned ok on 8000, and an unauthenticated laboratory request through the Vite proxy returned HTTP 401. No blocking failures remain in the tested local workflow.

## Operational limits

Qualification checks and direct clinical communication happen outside the software. Staff must document them. The verification exercise used synthetic credentials and simulated contact. Optional mail delivery was mocked. No real messages were sent during QA. Browser printing depends on the installed PDF viewer and printer. The tests checked the document and download, without sending output to a physical printer. The laboratory worklist currently loads the hospital's tests for client-side filtering. Large production workloads and external labs are outside this local release.

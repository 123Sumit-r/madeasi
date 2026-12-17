# MADEASI / MediQueue remaining tasks

**Day 8 close · 16 December 2026 · Target date 15 January 2027**

Local PostgreSQL, API regression, four-role browser workflows, live triage, mobile layouts and redacted screenshots passed. [Day 8 evidence](DAY_8_COMPLETION_REPORT.md) records the scope.

## Day 9 execution checklist

1. Obtain a working local Docker engine and Compose v2. Confirm both the client and daemon respond. Choose an unused Compose project name and confirm ports 5173 and 8080 are free.
2. Use disposable credentials and a fresh project-scoped test volume. Match the database name and user in the Postgres and backend settings. Set the JDBC host to `postgres` and the AI host to `ai-service`. Keep rendered secrets out of logs and version control.
3. Run `docker compose -p <unique-project> config --quiet` and then `docker compose -p <unique-project> up --build -d` with the same environment. Inspect service status, health and redacted logs. Check for empty-volume initialization, schema validation and `uq_active_doctor_appointment_slot`.
4. Exercise Nginx to Spring Boot, database access and Spring Boot to FastAPI. Use disposable identities to verify JWT login, role denial, booking, conflict, cancellation and live triage. Confirm a second startup preserves the isolated test data. Clean only this run's fixtures and stop its containers. Preserve existing volumes.
5. Record the outcomes and rerun affected regressions after any fixes. Confirm that the intended V1.0 scope includes the current read-only hospital registry and hospital queue views.

## Before production

- Validate payment, email and WhatsApp providers, signed callbacks, retries and error handling with sandbox credentials in an authorized environment.
- Configure managed secrets including a stable JWT signing key, HTTPS, approved origins, monitoring and a tested PostgreSQL backup and restore procedure.
- Check the appointment index on every older database before accepting bookings. Use the [migration guide](DATABASE_MIGRATION_GUIDE.md).
- Review privacy, access controls and clinical safety independently before handling real patient data. Additional browser engines and physical devices remain untested.

<details>
<summary>Archived Day 7 snapshot from before these checks</summary>

# MADEASI / MediQueue — Remaining Tasks

**Updated:** 2026-12-16  
**Deadline:** 15 January 2027

## Completed in This Verification

- DB credential-based PostgreSQL connection and Hibernate schema validation.
- All eight existing database integration tests.
- Application of the active appointment-slot migration to the existing local database.
- Real concurrent booking/double-booking prevention verification.
- Authenticated real-HTTP E2E coverage for PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN.
- Final backend regression: 99/99 tests passing.

## Remaining Work

1. Finish actual authenticated browser walkthroughs for PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN using dedicated synthetic credentials; capture durable, redacted screenshots.
2. Verify appointment booking/status lifecycle, duplicate-booking feedback, AI triage, logout/session persistence, and the four requested responsive viewports in the rendered application.
3. Add maintainable browser E2E automation after the current credential-entry confirmation boundary is cleared.
4. Run Docker Compose startup when Docker is available.
5. Validate external payment gateway, email/WhatsApp notification providers, and webhooks with non-production credentials.
6. Before production, deploy behind TLS, use managed PostgreSQL backups, and provide a strong managed `JWT_SECRET`.
7. For any pre-existing database other than the one verified here, apply `database/migrations/02_active_appointment_slot_index.sql` before accepting concurrent appointment traffic.

</details>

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

1. Run Docker Compose startup and browser-rendered React E2E when those local executables are available.
2. Validate external payment gateway, email/WhatsApp notification providers, and webhooks with non-production credentials.
3. Before production, deploy behind TLS, use managed PostgreSQL backups, and provide a strong managed `JWT_SECRET`.
4. For any pre-existing database other than the one verified here, apply `database/migrations/02_active_appointment_slot_index.sql` before accepting concurrent appointment traffic.

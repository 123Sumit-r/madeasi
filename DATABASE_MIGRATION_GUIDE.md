# MADEASI / MediQueue — Database Migration Guide

### Day 28.1 · Virtual queue

Use [migration 25](database/migrations/25_local_virtual_queue.sql) after migration 24 and before loading the updated local backend. Retain a current backup. Use the existing local credentials and confirm the target database before running.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d mediqueue_db -f database/migrations/25_local_virtual_queue.sql
```

The script checks the local or QA database name and the Day 28 lab dependency. It runs in one transaction with a five-second lock timeout. If blocked, let the transaction roll back and retry during a quiet period. It reuses the daily doctor and hospital token indexes and existing reserved-slot constraints. It adds nullable `queue_settings` to hospital policies and `token_created_at`, `skipped_at`, `travel_minutes` and `reinsert_after` to appointments.

The stamp and history triggers record token issuance and later status transitions. `queue_history` retains earlier slot associations and supplies the high-water mark for retired numbers. `queue_alerts` uniquely claims a notification event per appointment and issuance. `queue_observations` stores the last availability and comparison estimate. Restrict these tables to the application and authorized database operators.

Backfill runs only for open visits today or later in IST. It preserves existing numbers, uses the next daily number for missing values and leaves closed and past bookings alone. It never checks anyone in or writes a payment. A second pass with the same fixtures produced the same labels and no extra history. After migration verify that the following count is zero.

```sql
SELECT count(*) FROM appointments
WHERE appointment_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date
  AND status IN ('CONFIRMED','BOOKED','WAITING','CHECKED_IN','CALLED','IN_CONSULTATION','EMERGENCY_LEAVE')
  AND (token_number IS NULL OR queue_token IS NULL OR token_created_at IS NULL);
```

For an application rollback, retain the additive schema and history while reconciling in-flight tokens. Avoid issuing new bookings with a version that allocates online tokens only at check-in. Never reset the original database.

### Day 28 · Internal hospital laboratories

Run [migration 24](database/migrations/24_local_laboratory.sql) after migration 23, before running the updated local backend. Use the existing PostgreSQL credentials and a current backup. The script runs in one transaction with a five-second lock timeout and checks the database name and prerequisite schema. Re-running preserves existing rows.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d mediqueue_db -f database/migrations/24_local_laboratory.sql
```

Migration 24 extends the role check with LAB_TECHNICIAN while retaining legacy roles. It creates hospital_labs, lab_staff, lab_catalog, lab_requests, lab_tests, lab_events, lab_reports, lab_files, lab_escalations and lab_required. Report rows are individual versions. Structured observations live on their version as JSONB. The event ledger records status, estimates, actor, report, timestamp and reason. Protected files use PostgreSQL bytea and UUIDs.

Existing recommendations default to DATE_BASED. REPORT_BASED allows a nullable recommended_date and WAITING_FOR_REPORT. A date remains mandatory for DATE_BASED rows. No staff, sample catalog, lab orders or patient records are seeded. Enable and configure each hospital separately through Laboratory Management.

Verify with `SELECT current_database(), to_regclass('public.lab_reports'), to_regclass('public.lab_required');`. If the script fails, correct the reported prerequisite or lock conflict and rerun it. After clinical use, retain the new tables and versions when rolling the application back. A destructive schema rollback would lose medical evidence.

### Day 27 unified health records, follow-up appointments and reminders

After migration 22, run [23_local_health_records_followups.sql](database/migrations/23_local_health_records_followups.sql) with PostgreSQL `psql`. It is idempotent and transactional:
- Creates `follow_up_recommendations` (`original_appointment_id UNIQUE`, statuses `RECOMMENDED`, `BOOKED`, `COMPLETED`, `OVERDUE`, `CANCELLED`, foreign keys to `patients`, `appointments`, `health_records`, `doctors`, `hospitals`, plus indexes on patient, booked appointment, and doctor/hospital).
- Creates `follow_up_reminders` with unique deduplication key `(follow_up_id, recipient_user_id, reminder_kind)` supporting persistent `RECOMMENDED`, `BEFORE_3_DAYS`, `BEFORE_1_DAY`, `DUE_TODAY`, and `OVERDUE` reminders across restarts.
- Adds nullable `appointments.follow_up_id` referencing `follow_up_recommendations(id)` (plus index).
- Idempotently backfills existing `health_records.follow_up_date` entries (`>= '2026-01-01'`) as `COMPLETED`/`RECOMMENDED` recommendations while preserving all existing clinical records and appointments untouched.

```powershell
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d mediqueue_db -f database/migrations/23_local_health_records_followups.sql
```

### Day 26 family members and independent patient privacy

After migration 21, run [22_local_family_members_and_privacy.sql](database/migrations/22_local_family_members_and_privacy.sql) with PostgreSQL psql. It adds `patients.identity_verified` (`BOOLEAN NOT NULL DEFAULT TRUE`, distinguishing accountless unverified dependents until hospital check-in), creates `family_members` (with relationship constraint, link method, consent status, explicit `share_medical_history` and `is_guardian` flags, plus unique active link constraint `uq_active_family_link`), adds `uq_active_patient_appointment_slot` to prevent double-booking the same actual patient across different authorized accounts, and idempotently backfills existing family appointments without modifying or deleting any patient records.

```powershell
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d mediqueue_db -f database/migrations/22_local_family_members_and_privacy.sql
```

### Day 24 family booking and handoff

After migration 20, run [21_local_patient_handoff.sql](database/migrations/21_local_patient_handoff.sql) with PostgreSQL psql and an already configured local connection. For a fresh QA environment apply it to an isolated schema copy first. The script accepts only `mediqueue_db` and names matching `^madeasi_reception_qa_[0-9]+$`.

```powershell
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d mediqueue_db -f database/migrations/21_local_patient_handoff.sql
```

The transaction adds nullable `appointments.family_relationship` for family bookings, indexes for profile selection, demographic review and prior site check-ins, and `prescription_handoffs`. A receipt references one prescription version and the handing staff account, with a database timestamp. The version primary key prevents duplicate receipts. The script leaves existing profiles, appointments, prescriptions and audit history in place. It performs no merge or backfill. A lock timeout aborts the transaction. Resolve contention and rerun the same script.

On the Day 24 workstation both the QA copy and original database have already committed this migration twice. [Preservation checks and results](docs/day-24/REPORT.md) cover the original installation.

### Day 23 reception and queue operations

For the original local mediqueue_db after 18, apply [19](database/migrations/19_local_receptionist_queue_workflow.sql) then [20](database/migrations/20_local_receptionist_access.sql) using psql with ON_ERROR_STOP. Migration 19 adds hospital staff, nullable policy thresholds, accountless records, deferred tokens and visit states. Migration 20 adds temporary password expiry, the booking account, retained no-show reservations and emergency-leave support for the new statuses. Both were already applied on the handoff workstation by the end of Day 23. No data import or password provisioning is needed. See the [verification report](docs/day-23/REPORT.md).

### Day 22.1 hospital eligibility

Apply [18_local_hospital_eligibility.sql](database/migrations/18_local_hospital_eligibility.sql) after 17 before starting the new backend. The transaction defines the `association_hospitals` view and updates `operational_doctors` to use it. This schema change never approves a hospital or modifies a stored record. Previously provisioned doctor listings without an application retain the original legacy rule on active, unclassified hospitals. That rule cannot authorize a new application.

The [separate local utility](verification/local-demo-hospitals.ps1) is exclusively for the original Windows development checkout, its pinned PostgreSQL cluster and the existing Day 18 dataset. It is outside the Spring artifact, launcher and migration chain. Never include local demo data or its credentials in production backups or releases. The schema migration and the development import both support replay.

From the original checkout with its existing private local database environment, make a private backup first. Run the SQL migration with the local PostgreSQL administrator. The last two lines apply only to the original local development database with the Day 18 fixtures.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/18_local_hospital_eligibility.sql
$env:SPRING_PROFILES_ACTIVE='local,accounts'
.\verification\local-demo-hospitals.ps1 -Reconcile
```

The [fixture importer](verification/LocalDemoHospitals.java) verifies the original identities, reserved addresses, disabled passwords, unmodified application state and existing doctors. It imports simulated email confirmation, approval metadata, three available departments and clearly marked placeholder documents for each original demo hospital. It records the synthetic source in status history and audit logs. Already classified rows are skipped, including suspended or rejected hospitals. It never resets credentials or creates doctors or hospitals. Restore a consistent private backup for a rollback. Keep the per-user Windows DPAPI credential files under `%LOCALAPPDATA%\MADEASI-LocalDemo` private and separate from the repository.

### Day 22 prescription versions

Use [17_local_prescriptions.sql](database/migrations/17_local_prescriptions.sql) after migration 16 on the existing local PostgreSQL 17 database. Back up the database privately, pause writes and apply from the project root.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/17_local_prescriptions.sql
```

The transactional migration adds `prescription_versions` with foreign keys to consultation sessions and author accounts. Each version stores a structured JSONB snapshot of the visit identity, instructions and ordered medicine entries. Per-visit version numbers are unique. A partial unique index permits at most one ISSUED row per consultation. PostgreSQL prevents changes to document content, author, issue time and version. Only a reasoned retirement with the original author can change the status. The existing privileged deletion audit trigger is reused.

The optional DRAFT is part of the existing revision-controlled consultation JSON. The final health record references version 1. Ownership and facility associations follow the existing consultation and appointment keys. The migration creates no clinical seed data. Preserve sessions, versions, health records, accounts and audit history together during recovery. Restore a consistent backup and compatible code if necessary. Dropping this table would lose prescriptions and retirement evidence.

### Day 21 consultation records

Apply [16_local_consultations.sql](database/migrations/16_local_consultations.sql) after migration 15 on the original local PostgreSQL 17 database. Back up the database privately and pause writes during the migration.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/16_local_consultations.sql
```

The migration adds optional surgery and family history columns to `patient_profile_details`. The primary key of `consultation_sessions` references the existing appointment. This row holds a versioned draft, visit-specific sharing timestamps and a unique final health record link. The existing unique appointment key on `health_records` prevents duplicate summaries. `record_amendments` references the original record and author. History, amendment and audit indexes support lookups. Triggers block updates to finalized records, completed sessions and amendments, and record metadata for privileged database deletions.

The script is transactional and replayable. It creates no patients or clinical seed data. Preserve draft, history, consent and audit data together in backups. For recovery, stop writes and restore a consistent backup with the matching application version. Avoid older raw record endpoints when restoring environments containing clinical notes.

### Resumable doctor onboarding

After migration 14, apply [15_local_doctor_onboarding.sql](database/migrations/15_local_doctor_onboarding.sql) to the original local database before starting the updated backend.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/15_local_doctor_onboarding.sql
```

The script adds a nullable JSONB column to `doctor_applications` for unfinished profiles and site selections. It leaves existing records and approval states intact. Only DRAFT and CHANGES_REQUESTED applications may contain a saved draft. Treat backups as private. Dropping the column would discard saved progress.

### Day 20 doctor review and site calendars

Apply [14_local_doctor_applications.sql](database/migrations/14_local_doctor_applications.sql) after migration 13 on the original Windows PostgreSQL database. Stop booking writes during the upgrade and back up the database, including private evidence, before changing versions. From the repository root using your authenticated local connection, run

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/14_local_doctor_applications.sql
```

The transaction uses a five-second lock timeout. It adds doctor_applications, doctor_invitations, doctor_documents, doctor_history, the operational_doctors view and association_status and association_revision on doctors. One doctor login may have several site records, each with its own existing doctor_profile_details calendar. The unique user and license columns on doctors are replaced by a unique user/hospital pair, a license lookup index and a unique normalized council/number pair on applications. Existing licenses without an authority are reserved by application validation. Existing doctor IDs, foreign keys and bookings remain intact. Legacy rows have an active association and no invented review record.

Use the updated [demo seed](database/seeds/12_local_demo_directory.sql) for replays. The former conflict target on medical_license_no is no longer unique. Both migration replay and seed replay were checked on the local installation. Compare counts of hospitals, doctors, appointments and operational_doctors before reopening. Protect backups of every evidence version. For rollback, keep writes paused and restore a consistent pre-upgrade backup and matching code. An older backend assumes one site per account and lacks the new booking gates. This migration does not belong to Docker Beta.

### Day 19 hospital applications

After local migration 12, apply [13_local_hospital_applications.sql](database/migrations/13_local_hospital_applications.sql) with psql against the original `mediqueue_db` before starting the updated backend. The script runs transactionally, takes a five-second lock timeout and supports replays. This installation has already run it twice. No seed or backfill is needed. Other installations should check for existing registration numbers that collide after punctuation removal and uppercasing. A collision aborts the migration and requires data review.

The existing hospital row now stores submission and status dates, revision, representative, establishment year, website, description and nullable application status. The state constraint keeps new listings active only when approved. Original records retain NULL status and their existing flags. Unique indexes protect registration keys, applicant accounts and application sites. A status/date index supports review. New child tables store private file bytes and revision history with foreign keys to hospitals and actors. Existing services, users, audit logs and notifications remain authoritative. Include the private documents in protected backups. Do not apply this migration to Docker Beta.

For the original Windows application, install [07_local_accounts.sql](database/migrations/07_local_accounts.sql) on the existing core schema. [Local instructions and preservation checks](LOCAL_AUTHENTICATION.md) describe the upgrade. Migrations 04 through 06 belong to the separate beta.

For the Day 14 patient profile, apply [08_local_patient_profile.sql](database/migrations/08_local_patient_profile.sql) after 07 using the same local PostgreSQL connection and role. This migration has already run on the original Windows installation. It adds a private extension table keyed by patient ID. The first profile save creates its row. Existing patient and user data require no backfill. Include the table in private backups. Do not run the migration on Docker Beta.

### Day 15 doctor profile and calendar

Apply [09_local_doctor_calendar.sql](database/migrations/09_local_doctor_calendar.sql) after 08 on the original Windows `mediqueue_db` before starting the updated local backend. The original installation already has this migration. With the existing authenticated local PostgreSQL connection, run from the repository root in PowerShell.

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -p 5432 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/09_local_doctor_calendar.sql
```

The transaction adds only `doctor_profile_details`, keyed by doctor ID. The first profile or schedule save creates the row. Include its JPEG thumbnail, biography, languages and versioned JSONB schedule in private backups. The original consultation fee stays in `doctors`. Existing appointments and the active-slot unique index stay in place. No backfill is needed. Without a saved schedule, booking keeps daily 09:00–17:00 IST hours with 30-minute visits.

Verify with `SELECT to_regclass('public.doctor_profile_details');`. The migration can be reapplied. For application rollback, retain the extension table and pause new bookings until the calendar rules are enforced again. Keep Docker Beta on its separate migration sequence.

### Day 15.2 emergency leave

Apply [10_local_emergency_leave.sql](database/migrations/10_local_emergency_leave.sql) after 09 before starting the updated local backend. Use the same local psql command as above with the new file name. This migration has already run on the original Windows installation. Include it when preparing a disposable local test database. Docker Beta uses its own migration sequence.

The transaction adds `EMERGENCY_LEAVE` to the appointment status constraint and creates `doctor_emergency_leave` and `emergency_leave_visits`. Back up both tables privately with appointments and notifications. The existing active-slot index retains affected reservations. A partial unique index permits one unresolved leave per appointment. Existing records need no backfill. Older application versions cannot interpret the new status. Resolve outstanding leave through the updated app before considering rollback.

### Day 16 doctor and hospital search

No new migration is required. The local search endpoints read the core tables, doctor details from 09 and emergency closures from 10. Apply through 10 on a fresh local test installation. Search does not store patient queries or copy appointment data into a search index. Location searches use the stored address, city, state and postal code. The schema has no separate locality or hospital photo field.

### Day 17 live queues

Apply [11_local_queue_pause.sql](database/migrations/11_local_queue_pause.sql) after 10 using the same local psql command. It has been applied to the original Windows installation. It adds one nullable date, `doctor_profile_details.queue_paused_on`. A pause applies only to the current IST date and survives restarts. It stops consultation starts while preserving bookings, schedules, payments and queue order. No backfill is needed. The migration is idempotent and older builds can ignore the column. Keep it out of Docker Beta.

The WebSocket broker is in memory. There is no event table or message history to migrate. The existing REST data and in-app notifications remain authoritative. When `JWT_SECRET` is unset, the original Windows launcher keeps the local signing key in the current user's DPAPI-protected `.beta-private/local-jwt.dpapi` file. Keep it private and separate from database exports. The first switch from an ephemeral key requires sign-in again. A change of key invalidates old sessions.

### Local discovery and demo directory

On the original Windows database only, apply [12_local_discovery.sql](database/migrations/12_local_discovery.sql) after 11. It adds demo flags, locality, opening hours and conditions treated. The optional latitude, longitude and external place ID fields are nullable. No coordinates or place IDs are inferred. Existing records default to non-demo. This migration does not insert hospitals.

The requested [demo seed](database/seeds/12_local_demo_directory.sql) has been run on this installation. It is a separate, local-only opt-in for new installations. From a PowerShell session with the usual PostgreSQL credentials, run

```powershell
Set-Location C:\mediqueue
$env:PGCLIENTENCODING = 'UTF8'
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/migrations/12_local_discovery.sql
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f database/seeds/12_local_demo_directory.sql
```

Each hospital uses a unique registration number and one administrator. Each doctor uses a unique license identifier and a separate account. Demo accounts use reserved contact details and have no usable shared password. Replaying the seed preserves IDs, existing schedule edits and bookings. Application restarts never run the seed. Demo visits use the same local queue and appointment tables as other visits. Do not treat demo contacts as real providers or export demo data to production. Docker Beta is unchanged.

## 1. Migration Strategy

MediQueue uses plain, deterministic PostgreSQL DDL scripts paired with Hibernate schema validation (`spring.jpa.hibernate.ddl-auto=validate`) in `backend/src/main/resources/application.properties`. No secondary migration engine (Flyway/Liquibase) is configured in `backend/pom.xml`.

## 2. Schema & Migration Scripts

| Order | Script Path | Purpose | Status |
| :--- | :--- | :--- | :--- |
| 1 | `database/schema/01_madeasi_core_schema.sql` | Creates all 14 core tables, enums, foreign keys, daily token index (`uq_daily_doctor_token`), and partial active-slot index (`uq_active_doctor_appointment_slot`) | Existing core schema |
| 2 | `database/migrations/02_active_appointment_slot_index.sql` | Idempotently enforces `CREATE UNIQUE INDEX IF NOT EXISTS uq_active_doctor_appointment_slot ON appointments(hospital_id, doctor_id, appointment_date, slot_time) WHERE slot_time IS NOT NULL AND status <> 'CANCELLED';` for existing databases | Verified on disposable PostgreSQL 17.12, including replay |

### Fresh Compose volumes

Docker also runs [03_runtime_role.sql](database/docker/03_runtime_role.sql) once after the two scripts. Set a distinct application role and password before initialization. Future tables and sequences need explicit grants. For existing installations, review owners and grants with the database administrator before changing credentials. Environment changes alone do not provision or rotate database roles. Preserve existing volumes.

## 3. Applying Schema & Migrations on PostgreSQL

Ensure the `mediqueue_db` database exists, then run scripts in order via `psql`:

```powershell
$env:PGPASSWORD = "<your-postgres-password>"
psql -h localhost -p 5432 -U postgres -d mediqueue_db -f C:\mediqueue\database\schema\01_madeasi_core_schema.sql
psql -h localhost -p 5432 -U postgres -d mediqueue_db -f C:\mediqueue\database\migrations\02_active_appointment_slot_index.sql
```

## 4. Verification

After applying scripts, run the backend integration suite so Hibernate validates entity-to-table mappings against PostgreSQL:

```powershell
cd C:\mediqueue\backend
$env:DB_PASSWORD = "<your-postgres-password>"
.\mvnw.cmd test
```

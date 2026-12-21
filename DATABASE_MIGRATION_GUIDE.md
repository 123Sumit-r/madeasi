# MADEASI / MediQueue — Database Migration Guide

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

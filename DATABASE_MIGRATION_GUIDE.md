# MADEASI / MediQueue — Database Migration Guide

For the original Windows application, install [07_local_accounts.sql](database/migrations/07_local_accounts.sql) on the existing core schema. [Local instructions and preservation checks](LOCAL_AUTHENTICATION.md) describe the upgrade. Migrations 04 through 06 belong to the separate beta.

For the Day 14 patient profile, apply [08_local_patient_profile.sql](database/migrations/08_local_patient_profile.sql) after 07 using the same local PostgreSQL connection and role. This migration has already run on the original Windows installation. It adds a private extension table keyed by patient ID. The first profile save creates its row. Existing patient and user data require no backfill. Include the table in private backups. Do not run the migration on Docker Beta.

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

# MADEASI / MediQueue — Database Migration Guide

## 1. Migration Strategy

MediQueue uses plain, deterministic PostgreSQL DDL scripts paired with Hibernate schema validation (`spring.jpa.hibernate.ddl-auto=validate`) in `backend/src/main/resources/application.properties`. No secondary migration engine (Flyway/Liquibase) is configured in `backend/pom.xml`.

## 2. Schema & Migration Scripts

| Order | Script Path | Purpose | Status |
| :--- | :--- | :--- | :--- |
| 1 | `database/schema/01_madeasi_core_schema.sql` | Creates all 14 core tables, enums, foreign keys, daily token index (`uq_daily_doctor_token`), and partial active-slot index (`uq_active_doctor_appointment_slot`) | Existing core schema |
| 2 | `database/migrations/02_active_appointment_slot_index.sql` | Idempotently enforces `CREATE UNIQUE INDEX IF NOT EXISTS uq_active_doctor_appointment_slot ON appointments(hospital_id, doctor_id, appointment_date, slot_time) WHERE slot_time IS NOT NULL AND status <> 'CANCELLED';` for existing databases | Created (`BLOCKED` from live run here due to unset `DB_PASSWORD`) |

## 3. Applying Schema & Migrations on PostgreSQL

Ensure the `madeasi_db` database exists, then run scripts in order via `psql`:

```powershell
$env:PGPASSWORD = "<your-postgres-password>"
psql -h localhost -p 5432 -U postgres -d madeasi_db -f C:\mediqueue\database\schema\01_madeasi_core_schema.sql
psql -h localhost -p 5432 -U postgres -d madeasi_db -f C:\mediqueue\database\migrations\02_active_appointment_slot_index.sql
```

## 4. Verification

After applying scripts, run the backend integration suite so Hibernate validates entity-to-table mappings against PostgreSQL:

```powershell
cd C:\mediqueue\backend
$env:DB_PASSWORD = "<your-postgres-password>"
.\mvnw.cmd test
```

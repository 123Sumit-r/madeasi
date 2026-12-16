# MADEASI — Live PostgreSQL Database Schema Verification Report

**Verification Date:** 2026-12-06  
**Database:** `mediqueue_db`  
**PostgreSQL Version:** `17.11`  
**Authenticated User:** `postgres` (`localhost:5432`, via interactive PowerShell `psql.exe`)  
**Schema Source File:** `database/schema/01_madeasi_core_schema.sql`  
**Task 6 Status:** **COMPLETED**

---

## 1. Live Verification Summary

| Metric | Expected (Schema DDL) | Verified Live (`mediqueue_db`) | Status |
| :--- | :---: | :---: | :--- |
| **Database Connection** | `mediqueue_db` / PostgreSQL `17.11` | `mediqueue_db` / PostgreSQL `17.11` | **Passed** |
| **Tables** | `14` | `14` | **Passed** |
| **PRIMARY KEY Constraints (`p`)** | `14` | `14` | **Passed** |
| **FOREIGN KEY Constraints (`f`)** | `33` | `33` | **Passed** |
| **UNIQUE Constraints (`u`)** | `14` | `14` | **Passed** |
| **CHECK Constraints (`c`)** | `34` | `34` | **Passed** |
| **Total Constraints (`p + f + u + c`)** | `95` | `95` | **Passed** |
| **Custom `idx_` Indexes** | `12` | `12` | **Passed** |
| **Unique Backing Indexes (incl. `uq_daily_doctor_token`)** | `28` (`14` PK + `14` UNIQUE) | `28` (`uq_daily_doctor_token` Present) | **Passed** |
| **Total Indexes (`pg_indexes`)** | `40` | `40` | **Passed** |

---

## 2. Verified Tables (`14 / 14`)

All `14` tables in schema `public` of `mediqueue_db` exist and match `01_madeasi_core_schema.sql`:

1. `users`
2. `hospitals`
3. `patients`
4. `doctors`
5. `appointments`
6. `health_records`
7. `payments`
8. `diagnostic_reports`
9. `feedback`
10. `notifications`
11. `hospital_services`
12. `ai_triage_logs`
13. `patient_consents`
14. `audit_logs`

---

## 3. Constraint Category Breakdown (`95` Total)

| `contype` | Category | Verified Count | Notes |
| :---: | :--- | :---: | :--- |
| `c` | `CHECK` Constraints | `34` | Role enums, status enums, priority bounds (`1..5`), ratings (`1..5`), non-negative counts/fees, `amount > 0`, `date_of_birth <= CURRENT_DATE`, confidence (`0..1`). |
| `f` | `FOREIGN KEY` Constraints | `33` | Full relational integrity across all dependent healthcare, billing, consent, notification, and audit tables. |
| `p` | `PRIMARY KEY` Constraints | `14` | One `BIGSERIAL PRIMARY KEY (id)` on each of the `14` tables. |
| `u` | `UNIQUE` Constraints | `14` | `users(email, phone)`, `hospitals(registration_number)`, `patients(user_id, madeasi_health_id)`, `doctors(user_id, medical_license_no)`, `appointments(uq_daily_doctor_token)`, `health_records(appointment_id, record_code)`, `payments(payment_reference)`, `diagnostic_reports(report_code)`, `feedback(appointment_id)`, `hospital_services(uq_hospital_service)`. |
| — | **Total** | **`95`** | `0` missing and `0` duplicate constraints. |

---

## 4. Verified Foreign Key Relationships & Delete Rules (`33` Total)

| Child Table | FK Column | Referenced Table (`id`) | `ON DELETE` Rule |
| :--- | :--- | :--- | :--- |
| `hospitals` | `admin_user_id` | `users` | `SET NULL` |
| `patients` | `user_id` | `users` | `RESTRICT` |
| `doctors` | `user_id` | `users` | `RESTRICT` |
| `doctors` | `hospital_id` | `hospitals` | `RESTRICT` |
| `appointments` | `patient_id` | `patients` | `RESTRICT` |
| `appointments` | `doctor_id` | `doctors` | `RESTRICT` |
| `appointments` | `hospital_id` | `hospitals` | `RESTRICT` |
| `health_records` | `patient_id` | `patients` | `RESTRICT` |
| `health_records` | `doctor_id` | `doctors` | `RESTRICT` |
| `health_records` | `hospital_id` | `hospitals` | `RESTRICT` |
| `health_records` | `appointment_id` | `appointments` | `SET NULL` |
| `payments` | `appointment_id` | `appointments` | `RESTRICT` |
| `payments` | `patient_id` | `patients` | `RESTRICT` |
| `payments` | `hospital_id` | `hospitals` | `RESTRICT` |
| `diagnostic_reports` | `patient_id` | `patients` | `RESTRICT` |
| `diagnostic_reports` | `hospital_id` | `hospitals` | `RESTRICT` |
| `diagnostic_reports` | `ordered_by_doctor_id` | `doctors` | `SET NULL` |
| `diagnostic_reports` | `appointment_id` | `appointments` | `SET NULL` |
| `diagnostic_reports` | `health_record_id` | `health_records` | `SET NULL` |
| `feedback` | `patient_id` | `patients` | `RESTRICT` |
| `feedback` | `hospital_id` | `hospitals` | `RESTRICT` |
| `feedback` | `doctor_id` | `doctors` | `SET NULL` |
| `feedback` | `appointment_id` | `appointments` | `SET NULL` |
| `notifications` | `user_id` | `users` | `CASCADE` |
| `notifications` | `appointment_id` | `appointments` | `SET NULL` |
| `hospital_services` | `hospital_id` | `hospitals` | `CASCADE` |
| `ai_triage_logs` | `patient_id` | `patients` | `RESTRICT` |
| `ai_triage_logs` | `appointment_id` | `appointments` | `SET NULL` |
| `patient_consents` | `patient_id` | `patients` | `RESTRICT` |
| `patient_consents` | `hospital_id` | `hospitals` | `RESTRICT` |
| `patient_consents` | `doctor_id` | `doctors` | `SET NULL` |
| `audit_logs` | `actor_user_id` | `users` | `SET NULL` |
| `audit_logs` | `patient_id` | `patients` | `SET NULL` |

---

## 5. Index Verification (`40` Total Indexes)

- **Total Indexes in `pg_indexes` (`public` schema):** `40`
  - **Custom Performance Indexes (`12`):**
    1. `idx_users_role` on `users(role)`
    2. `idx_hospitals_city` on `hospitals(city)`
    3. `idx_patients_health_id` on `patients(madeasi_health_id)`
    4. `idx_doctors_hospital_dept` on `doctors(hospital_id, department)`
    5. `idx_appointments_queue` on `appointments(hospital_id, doctor_id, appointment_date, status)`
    6. `idx_appointments_patient` on `appointments(patient_id, appointment_date DESC)`
    7. `idx_health_records_patient` on `health_records(patient_id, visit_date DESC)`
    8. `idx_payments_patient_status` on `payments(patient_id, status)`
    9. `idx_diagnostic_reports_patient` on `diagnostic_reports(patient_id, report_status)`
    10. `idx_notifications_user_status` on `notifications(user_id, status)`
    11. `idx_patient_consents_lookup` on `patient_consents(patient_id, hospital_id, status)`
    12. `idx_audit_logs_patient_time` on `audit_logs(patient_id, created_at DESC)`
  - **Unique Constraint Backing Indexes (`28`):** `14` primary key indexes + `14` unique constraint indexes, including **`uq_daily_doctor_token`** on `appointments(hospital_id, doctor_id, appointment_date, token_number)` and **`uq_hospital_service`** on `hospital_services(hospital_id, service_name)`.

---

## 6. PostgreSQL CLI Verification Queries Used as Evidence

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -p 5432 -d mediqueue_db `
  -c "SELECT current_database(), current_user, version();" `
  -c "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;" `
  -c "SELECT contype, COUNT(*) FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype IN ('p','f','u','c') GROUP BY 1 ORDER BY 1;" `
  -c "SELECT conrelid::regclass AS table_name, contype, conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype IN ('p','f','u','c') ORDER BY 1, 2, 3;" `
  -c "SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;"
```

### Observed Verification Outcome
- **Connection:** `mediqueue_db`, user `postgres`, `PostgreSQL 17.11`
- **Tables:** `14`
- **Constraint Counts:** `c = 34`, `f = 33`, `p = 14`, `u = 14` (Total = `95`)
- **Indexes:** `40` total (`12` custom `idx_*` indexes + `28` PK/UNIQUE backing indexes, `uq_daily_doctor_token` present)
- **Remaining Issues:** None (`0` errors, `0` mismatches)

---

## 7. Current Migration Verification Addendum (2026-12-16)

The original catalog snapshot above was taken before the appointment active-slot migration had been applied to this pre-existing local database. During current verification, the repository migration `database/migrations/02_active_appointment_slot_index.sql` was applied successfully. The PostgreSQL partial unique index `uq_active_doctor_appointment_slot` now exists on `appointments(hospital_id, doctor_id, appointment_date, slot_time)` for non-cancelled, non-null slots.

`ConcurrentAppointmentBookingIntegrationTest` verified both the index presence and its behavior with two simultaneous service transactions: exactly one active appointment persisted and PostgreSQL rejected the competing insert with unique-violation SQL state `23505`. Hibernate schema validation and all 8 existing PostgreSQL integration tests also passed against this database.

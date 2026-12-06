# MADEASI — Database Schema Review (`01_madeasi_core_schema.sql`)

**Reviewed File:** `database/schema/01_madeasi_core_schema.sql`  
**Target Database:** `mediqueue_db` (PostgreSQL `17.11`)  
**Review Status:** Passed — No duplicate tables, no conflicting constraints, valid topological execution order, and full referential integrity.

---

## 1. Duplicate & Conflict Audit

- **Total Tables Defined:** `14` (`10` core domain tables + `4` healthcare security, service availability, and AI triage supporting tables).
- **Duplicate Table Names:** None (`0` duplicates).
- **Duplicate Constraint / Index Names:** None (`uq_daily_doctor_token`, `uq_hospital_service`, and all `12` `idx_*` index names are unique).
- **Execution Order / Circular Dependencies:** Clean topological order (`users` → `hospitals` → `patients` → `doctors` → `appointments` → `health_records` → `payments` → `diagnostic_reports` → `feedback` → `notifications` → `hospital_services` → `ai_triage_logs` → `patient_consents` → `audit_logs`). Every `REFERENCES` target is created before the referencing table.
- **Destructive Statements Check:** Uses `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` only. No `DROP`, `TRUNCATE`, or `DELETE` statements exist.

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    USERS ||--o| PATIENTS : "1:1 profile"
    USERS ||--o| DOCTORS : "1:1 profile"
    USERS ||--o{ NOTIFICATIONS : "1:N receives"
    USERS ||--o{ AUDIT_LOGS : "1:N triggers"

    HOSPITALS ||--o{ DOCTORS : "1:N employs"
    HOSPITALS ||--o{ HOSPITAL_SERVICES : "1:N offers"
    HOSPITALS ||--o{ APPOINTMENTS : "1:N hosts"
    HOSPITALS ||--o{ PATIENT_CONSENTS : "1:N scoped"

    PATIENTS ||--o{ APPOINTMENTS : "1:N books"
    DOCTORS ||--o{ APPOINTMENTS : "1:N attends"
    PATIENTS ||--o{ HEALTH_RECORDS : "1:N owns"
    PATIENTS ||--o{ DIAGNOSTIC_REPORTS : "1:N owns"
    PATIENTS ||--o{ PAYMENTS : "1:N pays"
    PATIENTS ||--o{ FEEDBACK : "1:N submits"
    PATIENTS ||--o{ AI_TRIAGE_LOGS : "1:N runs"
    PATIENTS ||--o{ PATIENT_CONSENTS : "1:N grants"

    APPOINTMENTS ||--o| HEALTH_RECORDS : "1:1 consultation record"
    APPOINTMENTS ||--o{ PAYMENTS : "1:N billing"
    APPOINTMENTS ||--o{ DIAGNOSTIC_REPORTS : "1:N test orders"
    APPOINTMENTS ||--o| FEEDBACK : "1:1 review"
    HEALTH_RECORDS ||--o{ DIAGNOSTIC_REPORTS : "1:N attached labs"
```

---

## 3. Relationships Verification

| Relationship Type | Connected Tables | Implementation Mechanism |
| :--- | :--- | :--- |
| **One-to-One (1:1)** | `users` ↔ `patients` | `patients.user_id` (`NOT NULL UNIQUE REFERENCES users(id)`) |
| **One-to-One (1:1)** | `users` ↔ `doctors` | `doctors.user_id` (`NOT NULL UNIQUE REFERENCES users(id)`) |
| **One-to-One (1:1)** | `appointments` ↔ `health_records` | `health_records.appointment_id` (`UNIQUE REFERENCES appointments(id)`) |
| **One-to-One (1:1)** | `appointments` ↔ `feedback` | `feedback.appointment_id` (`UNIQUE REFERENCES appointments(id)`) |
| **One-to-Many (1:N)** | `hospitals` → `doctors`, `hospital_services`, `appointments`, `health_records`, `diagnostic_reports` | Foreign key `hospital_id` |
| **One-to-Many (1:N)** | `patients` → `appointments`, `health_records`, `payments`, `diagnostic_reports`, `ai_triage_logs`, `patient_consents` | Foreign key `patient_id` |
| **One-to-Many (1:N)** | `users` → `notifications`, `audit_logs` | Foreign keys `user_id` / `actor_user_id` |
| **Many-to-Many (M:N)** | `patients` ↔ `hospitals` | Bridged via `appointments` and `patient_consents` |
| **Many-to-Many (M:N)** | `patients` ↔ `doctors` | Bridged via `appointments`, `health_records`, and `feedback` |

---

## 4. Table-by-Table Verification (Keys, Constraints & Purpose)

| # | Table | Primary Key | Foreign Keys | Key Unique & Check Constraints | Purpose |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `users` | `id` (`BIGSERIAL`) | None | `UNIQUE(email)`, `UNIQUE(phone)`, `CHECK(role IN (...))` | Auth credentials, role-based access (`PATIENT`, `DOCTOR`, `HOSPITAL_ADMIN`, `LAB_STAFF`, `SYSTEM_ADMIN`), account status. |
| 2 | `hospitals` | `id` (`BIGSERIAL`) | `admin_user_id → users(id) ON DELETE SET NULL` | `UNIQUE(registration_number)`, `CHECK(hospital_type IN (...))`, `total_beds >= 0`, `available_icu_beds >= 0` | Multi-hospital registry, capacity/ICU bed tracking, emergency availability. |
| 3 | `patients` | `id` (`BIGSERIAL`) | `user_id → users(id) ON DELETE RESTRICT` | `UNIQUE(user_id)`, `UNIQUE(madeasi_health_id)`, `date_of_birth <= CURRENT_DATE`, `gender`, `blood_group` checks | **MADEASI Lifetime Health ID** holder profile, blood group, allergies, chronic conditions, emergency contact. |
| 4 | `doctors` | `id` (`BIGSERIAL`) | `user_id → users(id) RESTRICT`, `hospital_id → hospitals(id) RESTRICT` | `UNIQUE(user_id)`, `UNIQUE(medical_license_no)`, fees `>= 0`, `avg_consultation_mins > 0` | Doctor profiles, department/specialty, OPD & emergency priority fees. |
| 5 | `appointments` | `id` (`BIGSERIAL`) | `patient_id`, `doctor_id`, `hospital_id` (`ON DELETE RESTRICT`) | `uq_daily_doctor_token UNIQUE(hospital_id, doctor_id, appointment_date, token_number)`, `token_number > 0`, `priority_level BETWEEN 1 AND 5`, `appointment_type`, `status` checks | OPD queue tokens, live queue state, paid emergency-priority appointments. |
| 6 | `health_records` | `id` (`BIGSERIAL`) | `patient_id`, `doctor_id`, `hospital_id` (`RESTRICT`), `appointment_id → appointments(id) SET NULL` | `UNIQUE(appointment_id)`, `UNIQUE(record_code)` | Cross-hospital clinical history (`JSONB` prescriptions & vitals), confidentiality flag. |
| 7 | `payments` | `id` (`BIGSERIAL`) | `appointment_id`, `patient_id`, `hospital_id` (`RESTRICT`) | `UNIQUE(payment_reference)`, `amount > 0`, `payment_category`, `payment_method`, `status` checks | Online OPD, emergency-priority, and diagnostic payment records (`INR`). |
| 8 | `diagnostic_reports` | `id` (`BIGSERIAL`) | `patient_id`, `hospital_id` (`RESTRICT`), `ordered_by_doctor_id`, `appointment_id`, `health_record_id` (`SET NULL`) | `UNIQUE(report_code)`, `source_type IN ('MANUAL_UPLOAD', 'API_INTEGRATION')`, `report_status` check | Manual PDF/file uploads and automated lab API sync (`structured_result_json`). |
| 9 | `feedback` | `id` (`BIGSERIAL`) | `patient_id`, `hospital_id` (`RESTRICT`), `doctor_id`, `appointment_id` (`SET NULL`) | `UNIQUE(appointment_id)`, `rating BETWEEN 1 AND 5`, `wait_time_rating BETWEEN 1 AND 5` | Post-visit patient ratings and wait-time reviews. |
| 10 | `notifications` | `id` (`BIGSERIAL`) | `user_id → users(id) CASCADE`, `appointment_id → appointments(id) SET NULL` | `channel IN ('EMAIL', 'WHATSAPP', 'SMS', 'IN_APP')`, `status` check | Multi-channel patient & staff alerts with delivery tracking. |
| 11 | `hospital_services` | `id` (`BIGSERIAL`) | `hospital_id → hospitals(id) CASCADE` | `uq_hospital_service UNIQUE(hospital_id, service_name)`, `available_slots >= 0`, `base_fee >= 0` | Real-time hospital service availability (ICU, MRI, OPD, Trauma, etc.). |
| 12 | `ai_triage_logs` | `id` (`BIGSERIAL`) | `patient_id` (`RESTRICT`), `appointment_id` (`SET NULL`) | `predicted_urgency IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')`, `confidence_score BETWEEN 0 AND 1`, `estimated_wait_mins >= 0` | FastAPI AI symptom triage recommendations & wait-time estimates. |
| 13 | `patient_consents` | `id` (`BIGSERIAL`) | `patient_id`, `hospital_id` (`RESTRICT`), `doctor_id` (`SET NULL`) | `consent_scope`, `status IN ('GRANTED', 'REVOKED', 'EXPIRED')` checks | Patient-controlled cross-hospital data sharing consent. |
| 14 | `audit_logs` | `id` (`BIGSERIAL`) | `actor_user_id → users(id) SET NULL`, `patient_id → patients(id) SET NULL` | `action IN ('VIEW', 'CREATE', 'UPDATE', 'EXPORT', 'ACCESS_DENIED', 'CONSENT_GRANTED', 'CONSENT_REVOKED')` | Immutable security audit trail for medical record access. |

---

## 5. Indexes & Design Notes

### Defined Performance Indexes (`12`)
- `idx_users_role` on `users(role)`
- `idx_hospitals_city` on `hospitals(city)`
- `idx_patients_health_id` on `patients(madeasi_health_id)`
- `idx_doctors_hospital_dept` on `doctors(hospital_id, department)`
- `idx_appointments_queue` on `appointments(hospital_id, doctor_id, appointment_date, status)`
- `idx_appointments_patient` on `appointments(patient_id, appointment_date DESC)`
- `idx_health_records_patient` on `health_records(patient_id, visit_date DESC)`
- `idx_payments_patient_status` on `payments(patient_id, status)`
- `idx_diagnostic_reports_patient` on `diagnostic_reports(patient_id, report_status)`
- `idx_notifications_user_status` on `notifications(user_id, status)`
- `idx_patient_consents_lookup` on `patient_consents(patient_id, hospital_id, status)`
- `idx_audit_logs_patient_time` on `audit_logs(patient_id, created_at DESC)`

### Minor Design Observations (Non-Blocking)
- **`updated_at` Maintenance:** `updated_at` defaults to `NOW()` at row insertion; in Phase 2 (Spring Boot JPA entities), annotate `updatedAt` with `@UpdateTimestamp` (or add a PostgreSQL `BEFORE UPDATE` trigger in a later migration) so updates automatically refresh the timestamp.
- **ICU Bed Bound:** `hospitals.available_icu_beds` and `total_beds` both enforce `>= 0`; a future migration may add `CHECK (available_icu_beds <= total_beds)` if total beds always include ICU beds.

---

## 6. Complete SQL Schema (`database/schema/01_madeasi_core_schema.sql`)

```sql
-- ============================================================================
-- MADEASI – Unified Digital Healthcare Platform
-- PostgreSQL 17 Core Relational Schema (Day 3)
-- Target Database: mediqueue_db
-- ============================================================================

-- 1. USERS (Authentication & Role-Based Access)
CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    email           VARCHAR(255) NOT NULL UNIQUE,
    phone           VARCHAR(20) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(30) NOT NULL CHECK (
                        role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'LAB_STAFF', 'SYSTEM_ADMIN')
                    ),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified     BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. HOSPITALS (Registered Healthcare Facilities)
CREATE TABLE IF NOT EXISTS hospitals (
    id                   BIGSERIAL PRIMARY KEY,
    admin_user_id        BIGINT REFERENCES users(id) ON DELETE SET NULL,
    registration_number  VARCHAR(100) NOT NULL UNIQUE,
    name                 VARCHAR(200) NOT NULL,
    hospital_type        VARCHAR(50) NOT NULL CHECK (
                             hospital_type IN ('GOVERNMENT', 'PRIVATE', 'MULTI_SPECIALTY', 'CLINIC', 'DIAGNOSTIC_CENTER')
                         ),
    email                VARCHAR(255),
    phone                VARCHAR(20) NOT NULL,
    address_line         TEXT NOT NULL,
    city                 VARCHAR(100) NOT NULL,
    state                VARCHAR(100) NOT NULL,
    pincode              VARCHAR(15) NOT NULL,
    total_beds           INTEGER NOT NULL DEFAULT 0 CHECK (total_beds >= 0),
    available_icu_beds   INTEGER NOT NULL DEFAULT 0 CHECK (available_icu_beds >= 0),
    emergency_available  BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified          BOOLEAN NOT NULL DEFAULT FALSE,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PATIENTS (MADEASI Lifetime Health ID Holder)
CREATE TABLE IF NOT EXISTS patients (
    id                       BIGSERIAL PRIMARY KEY,
    user_id                  BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    madeasi_health_id        VARCHAR(32) NOT NULL UNIQUE,
    full_name                VARCHAR(150) NOT NULL,
    date_of_birth            DATE NOT NULL CHECK (date_of_birth <= CURRENT_DATE),
    gender                   VARCHAR(20) NOT NULL CHECK (
                                 gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')
                             ),
    blood_group              VARCHAR(10) CHECK (
                                 blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN')
                             ),
    emergency_contact_name   VARCHAR(150),
    emergency_contact_phone  VARCHAR(20),
    address                  TEXT,
    allergies_summary        TEXT,
    chronic_conditions       TEXT,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. DOCTORS (Medical Practitioners Linked to Hospitals)
CREATE TABLE IF NOT EXISTS doctors (
    id                      BIGSERIAL PRIMARY KEY,
    user_id                 BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    hospital_id             BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    medical_license_no      VARCHAR(100) NOT NULL UNIQUE,
    full_name               VARCHAR(150) NOT NULL,
    specialization          VARCHAR(120) NOT NULL,
    department              VARCHAR(120) NOT NULL,
    qualification           VARCHAR(200) NOT NULL,
    experience_years        INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
    consultation_fee        NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (consultation_fee >= 0),
    emergency_priority_fee  NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (emergency_priority_fee >= 0),
    avg_consultation_mins   INTEGER NOT NULL DEFAULT 10 CHECK (avg_consultation_mins > 0),
    is_available            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. APPOINTMENTS (OPD Queue Tokens & Paid Emergency Priority)
CREATE TABLE IF NOT EXISTS appointments (
    id                     BIGSERIAL PRIMARY KEY,
    patient_id             BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id              BIGINT NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    hospital_id            BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    appointment_date       DATE NOT NULL,
    slot_time              TIME,
    token_number           INTEGER NOT NULL CHECK (token_number > 0),
    appointment_type       VARCHAR(30) NOT NULL DEFAULT 'REGULAR_OPD' CHECK (
                               appointment_type IN ('REGULAR_OPD', 'EMERGENCY_PRIORITY', 'FOLLOW_UP', 'TELECONSULT')
                           ),
    is_emergency_priority  BOOLEAN NOT NULL DEFAULT FALSE,
    priority_level         SMALLINT NOT NULL DEFAULT 3 CHECK (priority_level BETWEEN 1 AND 5),
    status                 VARCHAR(30) NOT NULL DEFAULT 'WAITING' CHECK (
                               status IN ('BOOKED', 'WAITING', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW')
                           ),
    chief_complaint        TEXT,
    estimated_wait_mins    INTEGER CHECK (estimated_wait_mins >= 0),
    checked_in_at          TIMESTAMPTZ,
    completed_at           TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_daily_doctor_token UNIQUE (hospital_id, doctor_id, appointment_date, token_number)
);

-- 6. HEALTH_RECORDS (Longitudinal Cross-Hospital Medical History)
CREATE TABLE IF NOT EXISTS health_records (
    id                 BIGSERIAL PRIMARY KEY,
    patient_id         BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id          BIGINT NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    hospital_id        BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    appointment_id     BIGINT UNIQUE REFERENCES appointments(id) ON DELETE SET NULL,
    record_code        VARCHAR(40) NOT NULL UNIQUE,
    visit_date         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    diagnosis          TEXT NOT NULL,
    symptoms_summary   TEXT,
    clinical_notes     TEXT,
    prescription_json  JSONB,
    vitals_json        JSONB,
    follow_up_date     DATE,
    is_confidential    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PAYMENTS (Online Consultation, Emergency Priority & Diagnostic Billing)
CREATE TABLE IF NOT EXISTS payments (
    id                  BIGSERIAL PRIMARY KEY,
    appointment_id      BIGINT REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id          BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    hospital_id         BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    payment_reference   VARCHAR(100) NOT NULL UNIQUE,
    gateway_order_id    VARCHAR(120),
    gateway_payment_id  VARCHAR(120),
    payment_category    VARCHAR(40) NOT NULL CHECK (
                            payment_category IN ('OPD_CONSULTATION', 'EMERGENCY_PRIORITY_FEE', 'DIAGNOSTIC_TEST', 'OTHER')
                        ),
    amount              NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    currency            VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_method      VARCHAR(30) CHECK (
                            payment_method IN ('UPI', 'CARD', 'NET_BANKING', 'WALLET', 'CASH')
                        ),
    status              VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (
                            status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')
                        ),
    paid_at             TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. DIAGNOSTIC_REPORTS (Manual Uploads & Automated Lab API Sync)
CREATE TABLE IF NOT EXISTS diagnostic_reports (
    id                      BIGSERIAL PRIMARY KEY,
    patient_id              BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    hospital_id             BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    ordered_by_doctor_id    BIGINT REFERENCES doctors(id) ON DELETE SET NULL,
    appointment_id          BIGINT REFERENCES appointments(id) ON DELETE SET NULL,
    health_record_id        BIGINT REFERENCES health_records(id) ON DELETE SET NULL,
    report_code             VARCHAR(50) NOT NULL UNIQUE,
    test_name               VARCHAR(200) NOT NULL,
    test_category           VARCHAR(100) NOT NULL,
    source_type             VARCHAR(30) NOT NULL CHECK (
                                source_type IN ('MANUAL_UPLOAD', 'API_INTEGRATION')
                            ),
    external_lab_name       VARCHAR(150),
    external_api_ref        VARCHAR(120),
    report_status           VARCHAR(30) NOT NULL DEFAULT 'ORDERED' CHECK (
                                report_status IN ('ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'COMPLETED', 'CANCELLED')
                            ),
    file_url                TEXT,
    findings_summary        TEXT,
    structured_result_json  JSONB,
    report_date             TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. FEEDBACK (Patient Ratings & Hospital/Doctor Reviews)
CREATE TABLE IF NOT EXISTS feedback (
    id                BIGSERIAL PRIMARY KEY,
    patient_id        BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    hospital_id       BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    doctor_id         BIGINT REFERENCES doctors(id) ON DELETE SET NULL,
    appointment_id    BIGINT UNIQUE REFERENCES appointments(id) ON DELETE SET NULL,
    rating            SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    wait_time_rating  SMALLINT CHECK (wait_time_rating BETWEEN 1 AND 5),
    comments          TEXT,
    is_anonymous      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. NOTIFICATIONS (Email, WhatsApp, SMS & In-App Alerts)
CREATE TABLE IF NOT EXISTS notifications (
    id                   BIGSERIAL PRIMARY KEY,
    user_id              BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    appointment_id       BIGINT REFERENCES appointments(id) ON DELETE SET NULL,
    channel              VARCHAR(20) NOT NULL CHECK (
                             channel IN ('EMAIL', 'WHATSAPP', 'SMS', 'IN_APP')
                         ),
    notification_type    VARCHAR(50) NOT NULL,
    recipient_address    VARCHAR(255) NOT NULL,
    subject              VARCHAR(200),
    message_body         TEXT NOT NULL,
    status               VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (
                             status IN ('PENDING', 'SENT', 'DELIVERED', 'FAILED')
                         ),
    provider_message_id  VARCHAR(120),
    sent_at              TIMESTAMPTZ,
    read_at              TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. HOSPITAL_SERVICES (Service & Resource Availability per Hospital)
CREATE TABLE IF NOT EXISTS hospital_services (
    id               BIGSERIAL PRIMARY KEY,
    hospital_id      BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    service_name     VARCHAR(150) NOT NULL,
    department       VARCHAR(120) NOT NULL,
    is_available     BOOLEAN NOT NULL DEFAULT TRUE,
    available_slots  INTEGER NOT NULL DEFAULT 0 CHECK (available_slots >= 0),
    base_fee         NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (base_fee >= 0),
    operating_hours  VARCHAR(100),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_hospital_service UNIQUE (hospital_id, service_name)
);

-- 12. AI_TRIAGE_LOGS (FastAPI Symptom Triage & Wait Estimation)
CREATE TABLE IF NOT EXISTS ai_triage_logs (
    id                      BIGSERIAL PRIMARY KEY,
    patient_id              BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    appointment_id          BIGINT REFERENCES appointments(id) ON DELETE SET NULL,
    symptoms_input          TEXT NOT NULL,
    predicted_urgency       VARCHAR(30) NOT NULL CHECK (
                                predicted_urgency IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')
                            ),
    recommended_department  VARCHAR(120) NOT NULL,
    estimated_wait_mins     INTEGER CHECK (estimated_wait_mins >= 0),
    confidence_score        NUMERIC(5, 4) CHECK (confidence_score BETWEEN 0 AND 1),
    model_version           VARCHAR(50),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. PATIENT_CONSENTS (Granular Cross-Hospital Data Sharing Consent)
CREATE TABLE IF NOT EXISTS patient_consents (
    id             BIGSERIAL PRIMARY KEY,
    patient_id     BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    hospital_id    BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    doctor_id      BIGINT REFERENCES doctors(id) ON DELETE SET NULL,
    consent_scope  VARCHAR(50) NOT NULL CHECK (
                       consent_scope IN ('FULL_HISTORY', 'RECORDS_ONLY', 'DIAGNOSTICS_ONLY', 'EMERGENCY_ACCESS')
                   ),
    status         VARCHAR(20) NOT NULL DEFAULT 'GRANTED' CHECK (
                       status IN ('GRANTED', 'REVOKED', 'EXPIRED')
                   ),
    granted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at     TIMESTAMPTZ,
    revoked_at     TIMESTAMPTZ
);

-- 14. AUDIT_LOGS (Immutable Access Trail for Sensitive Health Records)
CREATE TABLE IF NOT EXISTS audit_logs (
    id                BIGSERIAL PRIMARY KEY,
    actor_user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    patient_id        BIGINT REFERENCES patients(id) ON DELETE SET NULL,
    target_table      VARCHAR(60) NOT NULL,
    target_record_id  BIGINT,
    action            VARCHAR(30) NOT NULL CHECK (
                          action IN ('VIEW', 'CREATE', 'UPDATE', 'EXPORT', 'ACCESS_DENIED', 'CONSENT_GRANTED', 'CONSENT_REVOKED')
                      ),
    ip_address        VARCHAR(45),
    user_agent        TEXT,
    details_json      JSONB,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PERFORMANCE INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_hospitals_city ON hospitals(city);
CREATE INDEX IF NOT EXISTS idx_patients_health_id ON patients(madeasi_health_id);
CREATE INDEX IF NOT EXISTS idx_doctors_hospital_dept ON doctors(hospital_id, department);
CREATE INDEX IF NOT EXISTS idx_appointments_queue ON appointments(hospital_id, doctor_id, appointment_date, status);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS idx_health_records_patient ON health_records(patient_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_patient_status ON payments(patient_id, status);
CREATE INDEX IF NOT EXISTS idx_diagnostic_reports_patient ON diagnostic_reports(patient_id, report_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_status ON notifications(user_id, status);
CREATE INDEX IF NOT EXISTS idx_patient_consents_lookup ON patient_consents(patient_id, hospital_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_patient_time ON audit_logs(patient_id, created_at DESC);
```

---

## 7. PostgreSQL CLI Execution & Verification Commands

Run in PowerShell (`C:\mediqueue`) using `psql.exe` when ready to apply the schema to `mediqueue_db`:

```powershell
# Apply schema
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -p 5432 -d mediqueue_db -v ON_ERROR_STOP=1 -f "C:\mediqueue\database\schema\01_madeasi_core_schema.sql"

# Verify tables and foreign keys
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -p 5432 -d mediqueue_db -c "\dt" -c "SELECT conname, conrelid::regclass AS table_name, confrelid::regclass AS referenced_table FROM pg_constraint WHERE contype = 'f' ORDER BY table_name;"
```

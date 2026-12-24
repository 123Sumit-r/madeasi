\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;

DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.prescription_versions') IS NULL THEN
        RAISE EXCEPTION 'Expected local MADEASI after migration 17';
    END IF;
END $$;

-- 1. Support RECEPTIONIST role alongside existing roles.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
    role IN ('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'HOSPITAL_ADMIN', 'LAB_STAFF', 'SYSTEM_ADMIN')
);

-- 2. Hospital receptionists assigned strictly to one hospital.
CREATE TABLE IF NOT EXISTS hospital_receptionists (
    id                   BIGSERIAL PRIMARY KEY,
    user_id              BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    hospital_id          BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    full_name            VARCHAR(150) NOT NULL,
    created_by_user_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hospital_receptionists_hospital
    ON hospital_receptionists(hospital_id, id);

-- 3. Hospital-configurable late-arrival and no-show policies (unset until Hospital Admin configures them).
CREATE TABLE IF NOT EXISTS hospital_operational_policies (
    hospital_id             BIGINT PRIMARY KEY REFERENCES hospitals(id) ON DELETE CASCADE,
    late_arrival_grace_mins INTEGER CHECK (late_arrival_grace_mins IS NULL OR (late_arrival_grace_mins >= 0 AND late_arrival_grace_mins <= 240)),
    no_show_cutoff_mins     INTEGER CHECK (no_show_cutoff_mins IS NULL OR (no_show_cutoff_mins >= 0 AND no_show_cutoff_mins <= 480)),
    allow_late_check_in     BOOLEAN NOT NULL DEFAULT TRUE,
    release_no_show_slot    BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by_user_id      BIGINT REFERENCES users(id) ON DELETE SET NULL,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Allow walk-in patients without mandatory MADEASI user accounts.
ALTER TABLE patients ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(20);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS registered_hospital_id BIGINT REFERENCES hospitals(id) ON DELETE SET NULL;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS hospital_patient_id VARCHAR(40) UNIQUE;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS has_account BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_patients_contact_phone
    ON patients(contact_phone) WHERE contact_phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_patients_hospital_pid
    ON patients(registered_hospital_id, hospital_patient_id) WHERE hospital_patient_id IS NOT NULL;

-- 5. Appointments: separate online vs walk-in source, token after check-in, and split clinical/operational lifecycle.
ALTER TABLE appointments ALTER COLUMN token_number DROP NOT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS queue_token VARCHAR(20);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booking_source VARCHAR(20) NOT NULL DEFAULT 'ONLINE'
    CHECK (booking_source IN ('ONLINE', 'WALK_IN'));
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS visit_type VARCHAR(30) NOT NULL DEFAULT 'EXISTING_PATIENT'
    CHECK (visit_type IN ('NEW_PATIENT', 'EXISTING_PATIENT', 'FOLLOW_UP'));
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS checked_in_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS called_at TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS consultation_started_at TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS consultation_completed_at TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS visit_completed_at TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS visit_completed_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS is_late_arrival BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS late_adjustment_note VARCHAR(500);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS priority_authorized_by VARCHAR(150);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS priority_reason VARCHAR(500);

ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE appointments ADD CONSTRAINT appointments_status_check CHECK (
    status IN (
        'BOOKED', 'CONFIRMED', 'CHECKED_IN', 'WAITING', 'CALLED',
        'EMERGENCY_LEAVE', 'IN_CONSULTATION', 'CONSULTATION_COMPLETED',
        'VISIT_COMPLETED', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'RESCHEDULED'
    )
);

-- Keep slot reservation conflict index active while allowing cancelled, no-show, and rescheduled slots to release safely.
DROP INDEX IF EXISTS uq_active_doctor_appointment_slot;
CREATE UNIQUE INDEX uq_active_doctor_appointment_slot
    ON appointments(hospital_id, doctor_id, appointment_date, slot_time)
    WHERE slot_time IS NOT NULL AND status NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED');

CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_doctor_queue_token
    ON appointments(hospital_id, doctor_id, appointment_date, queue_token)
    WHERE queue_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_hospital_date_status
    ON appointments(hospital_id, appointment_date, status, doctor_id);

COMMIT;

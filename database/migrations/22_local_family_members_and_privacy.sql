\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;

DO $$ BEGIN
    IF (current_database() <> 'mediqueue_db' AND current_database() !~ '^madeasi_(?:reception|checkup|maven|family)_qa_[0-9]+$')
       OR to_regclass('public.prescription_handoffs') IS NULL THEN
        RAISE EXCEPTION 'Expected local MADEASI or isolated QA database after migration 21';
    END IF;
END $$;

-- 1. Distinguish verified patient identities from unverified dependents/walk-ins.
ALTER TABLE patients ADD COLUMN IF NOT EXISTS identity_verified BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE patients p
SET identity_verified = FALSE
WHERE p.user_id IS NULL
  AND NOT p.has_account
  AND p.identity_verified = TRUE
  AND NOT EXISTS (
      SELECT 1 FROM appointments a
      WHERE a.patient_id = p.id AND a.checked_in_by_user_id IS NOT NULL
  );

-- 2. Family member relationships & privacy/consent controls.
CREATE TABLE IF NOT EXISTS family_members (
    id                    BIGSERIAL PRIMARY KEY,
    owner_user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    patient_id            BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    relationship          VARCHAR(40) NOT NULL CHECK (
                              relationship IN ('Mother', 'Father', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Parent', 'Other')
                          ),
    link_method           VARCHAR(30) NOT NULL DEFAULT 'NEW_DEPENDENT' CHECK (
                              link_method IN ('NEW_DEPENDENT', 'EXISTING_HEALTH_ID')
                          ),
    consent_status        VARCHAR(20) NOT NULL DEFAULT 'GRANTED' CHECK (
                              consent_status IN ('PENDING', 'GRANTED', 'REVOKED')
                          ),
    share_medical_history BOOLEAN NOT NULL DEFAULT FALSE,
    is_guardian           BOOLEAN NOT NULL DEFAULT FALSE,
    responded_at          TIMESTAMPTZ,
    revoked_at            TIMESTAMPTZ,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_family_link
    ON family_members(owner_user_id, patient_id)
    WHERE consent_status IN ('PENDING', 'GRANTED');

CREATE INDEX IF NOT EXISTS idx_family_members_owner
    ON family_members(owner_user_id, consent_status, id);

CREATE INDEX IF NOT EXISTS idx_family_members_patient
    ON family_members(patient_id, consent_status, id);

-- 3. Prevent double-booking the same actual patient for the same date/slot even via multiple accounts.
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_patient_appointment_slot
    ON appointments(patient_id, appointment_date, slot_time)
    WHERE slot_time IS NOT NULL AND status NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED');

-- 4. Idempotent backfill for existing family bookings in appointments.
INSERT INTO family_members (owner_user_id, patient_id, relationship, link_method, consent_status, share_medical_history, is_guardian, responded_at)
SELECT DISTINCT ON (a.booked_by_user_id, a.patient_id)
    a.booked_by_user_id,
    a.patient_id,
    CASE
        WHEN a.family_relationship IN ('Mother', 'Father', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Parent', 'Other')
            THEN a.family_relationship
        ELSE 'Other'
    END,
    CASE WHEN p.has_account THEN 'EXISTING_HEALTH_ID' ELSE 'NEW_DEPENDENT' END,
    'GRANTED',
    FALSE,
    FALSE,
    NOW()
FROM appointments a
JOIN patients p ON p.id = a.patient_id
WHERE a.booked_by_user_id IS NOT NULL
ORDER BY a.booked_by_user_id, a.patient_id, a.id DESC
ON CONFLICT DO NOTHING;

COMMIT;

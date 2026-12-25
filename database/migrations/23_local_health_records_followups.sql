\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;

DO $$ BEGIN
    IF (current_database() <> 'mediqueue_db' AND current_database() !~ '^madeasi_(?:reception|checkup|maven|family|records)_qa_[0-9]+$')
       OR to_regclass('public.family_members') IS NULL THEN
        RAISE EXCEPTION 'Expected local MADEASI or isolated QA database after migration 22';
    END IF;
END $$;

-- 1. Structured follow-up recommendations created during consultations.
CREATE TABLE IF NOT EXISTS follow_up_recommendations (
    id                       BIGSERIAL PRIMARY KEY,
    patient_id               BIGINT NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    original_appointment_id  BIGINT NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
    health_record_id         BIGINT REFERENCES health_records(id) ON DELETE SET NULL,
    doctor_id                BIGINT NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    hospital_id              BIGINT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
    recommended_date         DATE NOT NULL,
    recommended_days         INTEGER CHECK (recommended_days IS NULL OR (recommended_days >= 1 AND recommended_days <= 3650)),
    reason                   VARCHAR(500) NOT NULL,
    instructions             VARCHAR(1000),
    status                   VARCHAR(20) NOT NULL DEFAULT 'RECOMMENDED' CHECK (
                                 status IN ('RECOMMENDED', 'BOOKED', 'COMPLETED', 'OVERDUE', 'CANCELLED')
                             ),
    booked_appointment_id    BIGINT REFERENCES appointments(id) ON DELETE SET NULL,
    completed_appointment_id BIGINT REFERENCES appointments(id) ON DELETE SET NULL,
    cancelled_at             TIMESTAMPTZ,
    cancelled_reason         VARCHAR(500),
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_follow_up_patient_status
    ON follow_up_recommendations(patient_id, status, recommended_date);
CREATE INDEX IF NOT EXISTS idx_follow_up_booked_appt
    ON follow_up_recommendations(booked_appointment_id) WHERE booked_appointment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_follow_up_doctor_date
    ON follow_up_recommendations(doctor_id, recommended_date);

-- 2. Persistent deduplication for scheduled follow-up reminders.
CREATE TABLE IF NOT EXISTS follow_up_reminders (
    id                BIGSERIAL PRIMARY KEY,
    follow_up_id      BIGINT NOT NULL REFERENCES follow_up_recommendations(id) ON DELETE CASCADE,
    recipient_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reminder_kind     VARCHAR(30) NOT NULL CHECK (
                          reminder_kind IN ('RECOMMENDED', 'BEFORE_3_DAYS', 'BEFORE_1_DAY', 'DUE_TODAY', 'OVERDUE')
                      ),
    scheduled_for     DATE NOT NULL,
    notification_id   BIGINT REFERENCES notifications(id) ON DELETE SET NULL,
    email_sent        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_follow_up_reminder_once UNIQUE (follow_up_id, recipient_user_id, reminder_kind)
);

-- 3. Link appointments back to follow-up recommendations when booked as a follow-up.
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS follow_up_id BIGINT REFERENCES follow_up_recommendations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_appointments_follow_up
    ON appointments(follow_up_id) WHERE follow_up_id IS NOT NULL;

-- 4. Backfill existing finalized consultations that specified a future/recorded follow_up_date without duplicating.
INSERT INTO follow_up_recommendations (
    patient_id, original_appointment_id, health_record_id, doctor_id, hospital_id,
    recommended_date, reason, instructions, status
)
SELECT r.patient_id,
       r.appointment_id,
       r.id,
       r.doctor_id,
       r.hospital_id,
       r.follow_up_date,
       COALESCE(NULLIF(btrim(s.summary->>'followUp'), ''), 'Doctor-recommended follow-up checkup'),
       s.summary->>'advice',
       CASE WHEN r.follow_up_date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'OVERDUE' ELSE 'RECOMMENDED' END
FROM health_records r
JOIN consultation_sessions s ON s.record_id = r.id AND s.appointment_id = r.appointment_id
JOIN appointments a ON a.id = r.appointment_id
WHERE r.follow_up_date IS NOT NULL
  AND a.status IN ('COMPLETED', 'CONSULTATION_COMPLETED', 'VISIT_COMPLETED')
ON CONFLICT (original_appointment_id) DO NOTHING;

COMMIT;

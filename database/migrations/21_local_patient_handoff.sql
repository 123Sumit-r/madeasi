\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
 IF (current_database()<>'mediqueue_db' AND current_database() !~ '^madeasi_reception_qa_[0-9]+$')
    OR NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
        AND table_name='appointments' AND column_name='booked_by_user_id') THEN
    RAISE EXCEPTION 'Expected original MADEASI or isolated reception QA after migration 20';
 END IF;
END $$;

-- Authorization derives from the prior booking, never from the relationship label.
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS family_relationship varchar(40)
 CHECK(family_relationship IS NULL OR (booked_by_user_id IS NOT NULL AND btrim(family_relationship)<>''));
CREATE INDEX IF NOT EXISTS family_booking_history ON appointments(booked_by_user_id,patient_id,id DESC)
 WHERE booked_by_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS patient_identity_review ON patients(date_of_birth,lower(btrim(full_name)));
CREATE INDEX IF NOT EXISTS checked_patient_site ON appointments(patient_id,hospital_id)
 WHERE checked_in_by_user_id IS NOT NULL;

-- One receipt for each issued version. Replacements require their own handoff.
CREATE TABLE IF NOT EXISTS prescription_handoffs (
    version_id bigint PRIMARY KEY REFERENCES prescription_versions(id),
    handed_by bigint NOT NULL REFERENCES hospital_receptionists(user_id),
    handed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMIT;

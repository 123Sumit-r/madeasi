\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
    IF current_database()<>'mediqueue_db' OR to_regclass('operational_doctors') IS NULL
    THEN RAISE EXCEPTION 'Expected local MADEASI after migration 14'; END IF;
END $$;

-- An owner-only checkpoint. Unsubmitted data must never change a directory listing.
ALTER TABLE doctor_applications ADD COLUMN IF NOT EXISTS onboarding_draft jsonb
    CHECK (onboarding_draft IS NULL OR
           (status IN ('DRAFT','CHANGES_REQUESTED') AND jsonb_typeof(onboarding_draft)='object'));
COMMIT;

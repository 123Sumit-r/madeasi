\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.doctor_emergency_leave') IS NULL THEN
        RAISE EXCEPTION 'Expected the original local MADEASI installation';
    END IF;
END $$;
ALTER TABLE hospitals
    ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS locality varchar(150),
    ADD COLUMN IF NOT EXISTS opening_hours varchar(200),
    ADD COLUMN IF NOT EXISTS latitude numeric(9,6) CHECK (latitude BETWEEN -90 AND 90),
    ADD COLUMN IF NOT EXISTS longitude numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
    ADD COLUMN IF NOT EXISTS external_place_id varchar(255);
ALTER TABLE doctors
    ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS conditions_treated varchar(500);
COMMIT;

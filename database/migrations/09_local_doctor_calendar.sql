\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.patient_profile_details') IS NULL THEN
        RAISE EXCEPTION 'Expected MADEASI local database after migration 08';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS doctor_profile_details (
    doctor_id bigint PRIMARY KEY REFERENCES doctors(id) ON DELETE CASCADE,
    biography varchar(2000),
    languages varchar(250),
    photo_jpeg bytea CHECK (octet_length(photo_jpeg) <= 1048576),
    schedule jsonb CHECK (jsonb_typeof(schedule) = 'object')
);
REVOKE ALL ON doctor_profile_details FROM PUBLIC;
COMMIT;

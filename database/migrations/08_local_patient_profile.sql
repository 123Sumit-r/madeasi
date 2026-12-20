\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.email_verification_tokens') IS NULL THEN
        RAISE EXCEPTION 'Expected MADEASI local accounts database after migration 07';
    END IF;
END $$;

-- Keep private additions out of the shared patient projection and existing rows.
CREATE TABLE IF NOT EXISTS patient_profile_details (
    patient_id bigint PRIMARY KEY REFERENCES patients(id) ON DELETE CASCADE,
    emergency_relationship varchar(80),
    current_medications varchar(2000),
    photo_jpeg bytea CHECK (octet_length(photo_jpeg) <= 1048576)
);
REVOKE ALL ON patient_profile_details FROM PUBLIC;
COMMIT;

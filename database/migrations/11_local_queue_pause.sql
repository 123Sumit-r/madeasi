-- Original Windows application only, after 10_local_emergency_leave.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.doctor_emergency_leave') IS NULL THEN
        RAISE EXCEPTION 'Expected original MADEASI database after migration 10';
    END IF;
END $$;
ALTER TABLE doctor_profile_details ADD COLUMN IF NOT EXISTS queue_paused_on date;
COMMIT;

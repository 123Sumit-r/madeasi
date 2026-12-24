\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
 IF current_database() <> 'mediqueue_db' OR to_regclass('hospital_receptionists') IS NULL THEN
    RAISE EXCEPTION 'Expected local MADEASI after migration 19';
 END IF;
END $$;

ALTER TABLE hospital_receptionists ADD COLUMN IF NOT EXISTS temporary_expires_at timestamptz;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booked_by_user_id bigint REFERENCES users(id);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS hold_no_show_slot boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS appointments_booker ON appointments(booked_by_user_id) WHERE booked_by_user_id IS NOT NULL;
-- Keep the migration 19 index in place. A manually retained no-show also blocks reuse.
CREATE UNIQUE INDEX IF NOT EXISTS uq_reserved_doctor_slot ON appointments(hospital_id,doctor_id,appointment_date,slot_time)
 WHERE slot_time IS NOT NULL AND status NOT IN ('CANCELLED','RESCHEDULED') AND (status <> 'NO_SHOW' OR hold_no_show_slot);
ALTER TABLE emergency_leave_visits DROP CONSTRAINT IF EXISTS emergency_leave_visits_prior_status_check;
ALTER TABLE emergency_leave_visits ADD CONSTRAINT emergency_leave_visits_prior_status_check
 CHECK(prior_status IN ('CONFIRMED','BOOKED','CHECKED_IN','WAITING','CALLED'));
COMMIT;

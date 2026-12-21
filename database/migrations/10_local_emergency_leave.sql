\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.doctor_profile_details') IS NULL THEN
        RAISE EXCEPTION 'Expected local MADEASI after migration 09';
    END IF;
END $$;

ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE appointments ADD CONSTRAINT appointments_status_check CHECK (
    status IN ('BOOKED','WAITING','IN_CONSULTATION','COMPLETED','CANCELLED','NO_SHOW','EMERGENCY_LEAVE')
);

CREATE TABLE IF NOT EXISTS doctor_emergency_leave (
    id bigserial PRIMARY KEY,
    doctor_id bigint NOT NULL REFERENCES doctors(id),
    leave_date date NOT NULL,
    starts_at time,
    ends_at time,
    private_reason varchar(500),
    created_at timestamptz NOT NULL DEFAULT now(),
    withdrawn_at timestamptz,
    CHECK ((starts_at IS NULL AND ends_at IS NULL) OR
        (starts_at IS NOT NULL AND ends_at IS NOT NULL AND starts_at < ends_at))
);
CREATE INDEX IF NOT EXISTS emergency_leave_active ON doctor_emergency_leave(doctor_id,leave_date)
    WHERE withdrawn_at IS NULL;

-- Keep the original slot and prior queue state even after a patient moves their visit.
CREATE TABLE IF NOT EXISTS emergency_leave_visits (
    leave_id bigint REFERENCES doctor_emergency_leave(id),
    appointment_id bigint REFERENCES appointments(id),
    original_slot time,
    prior_status varchar(30) NOT NULL CHECK (prior_status IN ('BOOKED','WAITING')),
    resolved_at timestamptz,
    PRIMARY KEY (leave_id,appointment_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_one_unresolved ON emergency_leave_visits(appointment_id)
    WHERE resolved_at IS NULL;
REVOKE ALL ON doctor_emergency_leave, emergency_leave_visits FROM PUBLIC;
COMMIT;

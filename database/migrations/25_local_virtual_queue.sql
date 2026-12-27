\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
 IF (current_database()<>'mediqueue_db' AND current_database() !~ '^madeasi_(reception|records|checkup|family|maven)_qa_[0-9]+$')
    OR to_regclass('public.lab_required') IS NULL THEN
    RAISE EXCEPTION 'Expected local MADEASI or isolated QA after migration 24';
 END IF;
END $$;
LOCK TABLE appointments IN SHARE ROW EXCLUSIVE MODE;
-- Reuse the core schema's daily number and label constraints.
CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_doctor_token
 ON appointments(hospital_id,doctor_id,appointment_date,token_number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_daily_doctor_queue_token
 ON appointments(hospital_id,doctor_id,appointment_date,queue_token) WHERE queue_token IS NOT NULL;
ALTER TABLE hospital_operational_policies ADD COLUMN IF NOT EXISTS queue_settings jsonb;
ALTER TABLE appointments
 ADD COLUMN IF NOT EXISTS token_created_at timestamptz,
 ADD COLUMN IF NOT EXISTS skipped_at timestamptz,
 ADD COLUMN IF NOT EXISTS travel_minutes integer CHECK (travel_minutes BETWEEN 0 AND 1440),
 ADD COLUMN IF NOT EXISTS reinsert_after timestamptz;

-- A token belongs to one confirmation, including when that confirmation moves off the day.
CREATE TABLE IF NOT EXISTS queue_history (
 id bigserial PRIMARY KEY, appointment_id bigint NOT NULL, patient_id bigint NOT NULL,
 health_id text, hospital_id bigint NOT NULL, doctor_id bigint NOT NULL, service_date date NOT NULL,
 slot_time time, token_number integer NOT NULL, token text NOT NULL, issued_at timestamptz NOT NULL,
 appointment_status text NOT NULL, queue_status text NOT NULL, checked_in_at timestamptz,
 actor_id bigint, reason text, policy jsonb, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS queue_day_numbers ON queue_history(hospital_id,doctor_id,service_date,token_number DESC);
CREATE INDEX IF NOT EXISTS queue_visit_history ON queue_history(appointment_id,id);
CREATE INDEX IF NOT EXISTS queue_running ON appointments(appointment_date,doctor_id,status,slot_time);
CREATE TABLE IF NOT EXISTS queue_alerts (
 appointment_id bigint REFERENCES appointments(id) ON DELETE CASCADE,
 issued_at timestamptz NOT NULL, event_key text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(appointment_id,issued_at,event_key)
);

CREATE TABLE IF NOT EXISTS queue_observations (
 appointment_id bigint PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
 issued_at timestamptz NOT NULL, availability text NOT NULL, estimate timestamp
);

CREATE OR REPLACE FUNCTION madeasi_queue_stamp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.queue_token IS NOT NULL AND (TG_OP='INSERT' OR NEW.token_created_at IS NULL
     OR (OLD.appointment_date,OLD.doctor_id,OLD.slot_time,OLD.queue_token)
        IS DISTINCT FROM (NEW.appointment_date,NEW.doctor_id,NEW.slot_time,NEW.queue_token)) THEN
    NEW.token_created_at:=clock_timestamp();
    NEW.reinsert_after:=NULL;
    NEW.skipped_at:=NULL;
 END IF;
 IF NEW.checked_in_at IS NOT NULL OR NEW.status IN ('CANCELLED','NO_SHOW') THEN
    NEW.skipped_at:=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION madeasi_queue_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.queue_token IS NULL OR (TG_OP='UPDATE' AND
 (OLD.token_created_at,OLD.status,OLD.checked_in_at,OLD.skipped_at,OLD.priority_level) IS NOT DISTINCT FROM
 (NEW.token_created_at,NEW.status,NEW.checked_in_at,NEW.skipped_at,NEW.priority_level)) THEN RETURN NEW; END IF;
 INSERT INTO queue_history(appointment_id,patient_id,health_id,hospital_id,doctor_id,service_date,
 slot_time,token_number,token,issued_at,appointment_status,queue_status,checked_in_at,actor_id,reason,policy)
 SELECT NEW.id,NEW.patient_id,p.madeasi_health_id,NEW.hospital_id,NEW.doctor_id,NEW.appointment_date,
 NEW.slot_time,NEW.token_number,NEW.queue_token,NEW.token_created_at,NEW.status,
 CASE WHEN NEW.status IN ('CONFIRMED','BOOKED','WAITING','CHECKED_IN') THEN
   CASE WHEN NEW.skipped_at IS NOT NULL THEN 'SKIPPED'
        WHEN NEW.checked_in_at IS NULL THEN 'VIRTUAL_WAITING' ELSE 'WAITING' END
 WHEN NEW.status IN ('VISIT_COMPLETED','CONSULTATION_COMPLETED') THEN 'COMPLETED'
 ELSE NEW.status END,NEW.checked_in_at,
 coalesce(nullif(current_setting('madeasi.actor',true),'')::bigint,
   CASE WHEN NEW.status IN ('IN_CONSULTATION','CONSULTATION_COMPLETED','EMERGENCY_LEAVE') THEN d.user_id
        WHEN NEW.status='VISIT_COMPLETED' THEN NEW.visit_completed_by_user_id
        WHEN NEW.status='WAITING' THEN NEW.checked_in_by_user_id ELSE coalesce(NEW.booked_by_user_id,p.user_id) END),
 coalesce(nullif(current_setting('madeasi.review',true),''),NEW.late_adjustment_note),
 to_jsonb(pol)
 FROM patients p JOIN doctors d ON d.id=NEW.doctor_id
 LEFT JOIN hospital_operational_policies pol ON pol.hospital_id=NEW.hospital_id WHERE p.id=NEW.patient_id;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER madeasi_stamp BEFORE INSERT OR UPDATE ON appointments
 FOR EACH ROW EXECUTE FUNCTION madeasi_queue_stamp();
CREATE OR REPLACE TRIGGER madeasi_history AFTER INSERT OR UPDATE ON appointments
 FOR EACH ROW EXECUTE FUNCTION madeasi_queue_history();

-- Keep legacy numbers. Never manufacture tokens for historical or closed visits.
WITH missing AS (
 SELECT id, coalesce(max(token_number) OVER w,0) +
 count(*) FILTER (WHERE token_number IS NULL AND status IN ('CONFIRMED','BOOKED','WAITING','CHECKED_IN','CALLED','IN_CONSULTATION','EMERGENCY_LEAVE'))
 OVER (PARTITION BY hospital_id,doctor_id,appointment_date ORDER BY created_at,id) AS n
 FROM appointments WHERE appointment_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date
 WINDOW w AS (PARTITION BY hospital_id,doctor_id,appointment_date)
)
UPDATE appointments a SET token_number=missing.n FROM missing
 WHERE missing.id=a.id AND token_number IS NULL
 AND status IN ('CONFIRMED','BOOKED','WAITING','CHECKED_IN','CALLED','IN_CONSULTATION','EMERGENCY_LEAVE');
UPDATE appointments SET queue_token=coalesce(queue_token,'T-'||lpad(token_number::text,greatest(3,length(token_number::text)),'0'))
 WHERE token_number IS NOT NULL AND token_created_at IS NULL
 AND appointment_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date
 AND status IN ('CONFIRMED','BOOKED','WAITING','CHECKED_IN','CALLED','IN_CONSULTATION','EMERGENCY_LEAVE');
COMMIT;

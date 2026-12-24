\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
    IF current_database()<>'mediqueue_db' OR to_regclass('consultation_sessions') IS NULL
    THEN RAISE EXCEPTION 'Expected local MADEASI after migration 16'; END IF;
END $$;

-- A draft belongs to the revision-checked consultation. Only finalized
-- documents enter this table. Patient/site ownership follows the original visit.
CREATE TABLE IF NOT EXISTS prescription_versions (
    id bigserial PRIMARY KEY,
    appointment_id bigint NOT NULL REFERENCES consultation_sessions(appointment_id),
    version integer NOT NULL CHECK (version>0),
    author_user_id bigint NOT NULL REFERENCES users(id),
    issued_at timestamptz NOT NULL DEFAULT now(),
    content jsonb NOT NULL CHECK (jsonb_typeof(content)='object'
        AND content->'plan'->'medicines' IS NOT NULL
        AND jsonb_typeof(content->'plan'->'medicines')='array'
        AND jsonb_array_length(content->'plan'->'medicines')<=30),
    status varchar(12) NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED','SUPERSEDED','CANCELLED')),
    closed_at timestamptz, closed_by bigint REFERENCES users(id), reason varchar(500),
    UNIQUE (appointment_id,version),
    CHECK ((status='ISSUED' AND closed_at IS NULL AND closed_by IS NULL AND reason IS NULL)
        OR (status<>'ISSUED' AND closed_at IS NOT NULL AND closed_by IS NOT NULL
            AND closed_by=author_user_id AND reason IS NOT NULL AND btrim(reason)<>''))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_current_prescription ON prescription_versions(appointment_id) WHERE status='ISSUED';
CREATE INDEX IF NOT EXISTS prescriptions_by_author ON prescription_versions(author_user_id,issued_at DESC);

CREATE OR REPLACE FUNCTION guard_prescription_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status<>'ISSUED' OR NEW.status='ISSUED' OR
       ROW(NEW.id,NEW.appointment_id,NEW.version,NEW.author_user_id,NEW.issued_at,NEW.content)
       IS DISTINCT FROM ROW(OLD.id,OLD.appointment_id,OLD.version,OLD.author_user_id,OLD.issued_at,OLD.content)
    THEN RAISE EXCEPTION 'An issued document can only be retired with a reason'; END IF;
    RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER preserve_prescription BEFORE UPDATE ON prescription_versions
    FOR EACH ROW EXECUTE FUNCTION guard_prescription_version();
CREATE OR REPLACE TRIGGER log_prescription_removal AFTER DELETE ON prescription_versions
    FOR EACH ROW EXECUTE FUNCTION audit_clinical_removal('id');
COMMIT;

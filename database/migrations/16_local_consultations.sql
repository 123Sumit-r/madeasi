\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
    IF current_database()<>'mediqueue_db' OR NOT EXISTS (
        SELECT FROM information_schema.columns WHERE table_schema='public'
        AND table_name='doctor_applications' AND column_name='onboarding_draft')
    THEN RAISE EXCEPTION 'Expected local MADEASI after migration 15'; END IF;
END $$;

ALTER TABLE patient_profile_details
    ADD COLUMN IF NOT EXISTS previous_surgeries varchar(2000),
    ADD COLUMN IF NOT EXISTS family_history varchar(2000);

-- Status belongs to appointments. A scoped grant here cannot activate a
-- legacy hospital-wide consent. Audit entries retain each grant/revocation.
CREATE TABLE IF NOT EXISTS consultation_sessions (
    appointment_id bigint PRIMARY KEY REFERENCES appointments(id),
    revision bigint NOT NULL DEFAULT 0 CHECK (revision>=0),
    draft jsonb CHECK (jsonb_typeof(draft)='object'),
    requested_at timestamptz, granted_at timestamptz, expires_at timestamptz, revoked_at timestamptz,
    record_id bigint UNIQUE REFERENCES health_records(id),
    summary jsonb CHECK (jsonb_typeof(summary)='object'),
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((record_id IS NULL AND summary IS NULL) OR
           (record_id IS NOT NULL AND summary IS NOT NULL AND draft IS NULL)),
    CHECK ((granted_at IS NULL AND expires_at IS NULL) OR
           (granted_at IS NOT NULL AND expires_at IS NOT NULL AND expires_at>granted_at
            AND expires_at<=granted_at+interval '1 hour'))
);
CREATE TABLE IF NOT EXISTS record_amendments (
    id bigserial PRIMARY KEY, record_id bigint NOT NULL REFERENCES health_records(id),
    author_user_id bigint NOT NULL REFERENCES users(id), author_name varchar(150) NOT NULL,
    reason varchar(500) NOT NULL CHECK (btrim(reason)<>''),
    correction varchar(2000) NOT NULL CHECK (btrim(correction)<>''),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS amendments_by_record ON record_amendments(record_id,id);
CREATE INDEX IF NOT EXISTS patient_timeline ON health_records(patient_id,visit_date DESC,id DESC);
CREATE INDEX IF NOT EXISTS consultation_audit ON audit_logs(target_table,target_record_id,created_at DESC);
-- The application has no delete route. Block in-place rewrites even by accidental SQL.
CREATE OR REPLACE FUNCTION preserve_clinical_original() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Finalized clinical information is append-only';
END $$;
CREATE OR REPLACE TRIGGER preserve_final_session BEFORE UPDATE ON consultation_sessions
    FOR EACH ROW WHEN (OLD.record_id IS NOT NULL) EXECUTE FUNCTION preserve_clinical_original();
CREATE OR REPLACE TRIGGER preserve_record BEFORE UPDATE ON health_records
    FOR EACH ROW EXECUTE FUNCTION preserve_clinical_original();
CREATE OR REPLACE TRIGGER preserve_amendment BEFORE UPDATE ON record_amendments
    FOR EACH ROW EXECUTE FUNCTION preserve_clinical_original();
-- No application delete operation. Even privileged maintenance leaves a trace.
CREATE OR REPLACE FUNCTION audit_clinical_removal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO audit_logs(target_table,target_record_id,action,details_json)
    VALUES (TG_TABLE_NAME, (to_jsonb(OLD)->>TG_ARGV[0])::bigint, 'UPDATE',
            jsonb_build_object('event','DATABASE_DELETE','principal',session_user));
    RETURN OLD;
END $$;
CREATE OR REPLACE TRIGGER log_record_removal AFTER DELETE ON health_records
    FOR EACH ROW EXECUTE FUNCTION audit_clinical_removal('id');
CREATE OR REPLACE TRIGGER log_amendment_removal AFTER DELETE ON record_amendments
    FOR EACH ROW EXECUTE FUNCTION audit_clinical_removal('id');
CREATE OR REPLACE TRIGGER log_session_removal AFTER DELETE ON consultation_sessions
    FOR EACH ROW EXECUTE FUNCTION audit_clinical_removal('appointment_id');
COMMIT;

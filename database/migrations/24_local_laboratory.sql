\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
 IF (current_database()<>'mediqueue_db' AND current_database() !~ '^madeasi_(reception|records|checkup|family|maven)_qa_[0-9]+$')
    OR to_regclass('public.follow_up_reminders') IS NULL THEN
    RAISE EXCEPTION 'Expected local MADEASI or isolated QA after migration 23';
 END IF;
END $$;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN
 ('PATIENT','DOCTOR','RECEPTIONIST','HOSPITAL_ADMIN','LAB_STAFF','SYSTEM_ADMIN','LAB_TECHNICIAN'));

CREATE TABLE IF NOT EXISTS hospital_labs (
 hospital_id bigint PRIMARY KEY REFERENCES hospitals, name varchar(150) NOT NULL,
 location varchar(250) NOT NULL, contact varchar(150) NOT NULL, hours varchar(200) NOT NULL,
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS lab_staff (
 id bigserial PRIMARY KEY, hospital_id bigint NOT NULL REFERENCES hospital_labs,
 user_id bigint NOT NULL UNIQUE REFERENCES users, full_name varchar(150) NOT NULL,
 must_change_password boolean NOT NULL DEFAULT true, temporary_expires_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(), session_version bigint NOT NULL DEFAULT 0,
 can_verify boolean NOT NULL DEFAULT false, qualification varchar(300), approved_by bigint REFERENCES users,
 CHECK (NOT can_verify OR (approved_by IS NOT NULL AND nullif(trim(qualification),'') IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS lab_staff_hospital ON lab_staff(hospital_id);
CREATE TABLE IF NOT EXISTS lab_catalog (
 id bigserial PRIMARY KEY, hospital_id bigint NOT NULL REFERENCES hospital_labs,
 name varchar(150) NOT NULL, category varchar(100) NOT NULL, description text, preparation text,
 minutes integer NOT NULL CHECK(minutes BETWEEN 1 AND 525600), sample boolean NOT NULL, active boolean NOT NULL,
 UNIQUE(hospital_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS lab_catalog_name ON lab_catalog(hospital_id,lower(name));
CREATE TABLE IF NOT EXISTS lab_requests (
 id bigserial PRIMARY KEY, code text NOT NULL UNIQUE, patient_id bigint NOT NULL REFERENCES patients,
 health_id text NOT NULL, hospital_id bigint NOT NULL REFERENCES hospital_labs,
 doctor_id bigint NOT NULL REFERENCES doctors, appointment_id bigint NOT NULL UNIQUE REFERENCES appointments,
 record_id bigint NOT NULL UNIQUE REFERENCES health_records, ordered_at timestamptz NOT NULL DEFAULT now(),
 reason text NOT NULL, priority text NOT NULL CHECK(priority IN ('ROUTINE','URGENT')), instructions text,
 UNIQUE(hospital_id,id)
);
CREATE INDEX IF NOT EXISTS lab_patient ON lab_requests(patient_id,ordered_at);
CREATE INDEX IF NOT EXISTS lab_doctor ON lab_requests(doctor_id);
CREATE TABLE IF NOT EXISTS lab_tests (
 id bigserial PRIMARY KEY, request_id bigint NOT NULL, hospital_id bigint NOT NULL, catalog_id bigint NOT NULL,
 FOREIGN KEY(hospital_id,request_id) REFERENCES lab_requests(hospital_id,id),
 FOREIGN KEY(hospital_id,catalog_id) REFERENCES lab_catalog(hospital_id,id),
 UNIQUE(request_id,catalog_id), name text NOT NULL, category text NOT NULL, preparation text,
 minutes integer NOT NULL, sample boolean NOT NULL, status text NOT NULL DEFAULT 'RECOMMENDED'
 CHECK(status IN ('RECOMMENDED','REGISTERED','SAMPLE_COLLECTED','IN_PROGRESS','AWAITING_VERIFICATION','REPORT_AVAILABLE','CANCELLED')),
 registered_at timestamptz, collected_at timestamptz, started_at timestamptz, expected_at timestamptz NOT NULL,
 delayed boolean NOT NULL DEFAULT false, cancellation text
);
CREATE INDEX IF NOT EXISTS lab_work ON lab_tests(hospital_id,status);
CREATE INDEX IF NOT EXISTS lab_late ON lab_tests(expected_at) WHERE NOT delayed AND status NOT IN ('REPORT_AVAILABLE','CANCELLED');
CREATE TABLE IF NOT EXISTS lab_reports (
 id bigserial PRIMARY KEY, test_id bigint NOT NULL REFERENCES lab_tests, version integer NOT NULL,
 UNIQUE(test_id,version), author bigint NOT NULL REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(),
 observations jsonb NOT NULL DEFAULT '[]', remarks text, completed_at timestamptz,
 state text NOT NULL CHECK(state IN ('DRAFT','SUBMITTED','VERIFIED','RELEASED')),
 verifier bigint REFERENCES users, verified_at timestamptz, released_at timestamptz, correction text,
 CHECK(state NOT IN ('VERIFIED','RELEASED') OR (verifier IS NOT NULL AND verifier<>author AND verified_at IS NOT NULL)),
 CHECK((state='RELEASED')=(released_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS lab_files (
 id uuid PRIMARY KEY, report_id bigint NOT NULL REFERENCES lab_reports, mime text NOT NULL,
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 5242880)
);
CREATE INDEX IF NOT EXISTS lab_file_report ON lab_files(report_id);
CREATE TABLE IF NOT EXISTS lab_events (
 id bigserial PRIMARY KEY, test_id bigint NOT NULL REFERENCES lab_tests, actor bigint REFERENCES users,
 event text NOT NULL, status text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 previous_estimate timestamptz, expected_at timestamptz, reason text, report_id bigint REFERENCES lab_reports
);
CREATE INDEX IF NOT EXISTS lab_history ON lab_events(test_id,id);
CREATE TABLE IF NOT EXISTS lab_escalations (
 report_id bigint PRIMARY KEY REFERENCES lab_reports, flagged_at timestamptz NOT NULL DEFAULT now(),
 flagged_by bigint NOT NULL REFERENCES users, reason text NOT NULL,
 communicated_at timestamptz, communicated_by bigint REFERENCES users, communication text,
 acknowledged_at timestamptz, acknowledged_by bigint REFERENCES users
);
ALTER TABLE follow_up_recommendations
 ADD COLUMN IF NOT EXISTS follow_up_type text NOT NULL DEFAULT 'DATE_BASED' CHECK(follow_up_type IN ('DATE_BASED','REPORT_BASED')),
 ADD COLUMN IF NOT EXISTS review_deadline date,
 ALTER COLUMN recommended_date DROP NOT NULL,
 DROP CONSTRAINT IF EXISTS follow_up_recommendations_status_check;
ALTER TABLE follow_up_recommendations ADD CONSTRAINT follow_up_recommendations_status_check
 CHECK(status IN ('WAITING_FOR_REPORT','RECOMMENDED','BOOKED','COMPLETED','OVERDUE','CANCELLED')
 AND (follow_up_type='REPORT_BASED' OR recommended_date IS NOT NULL));
CREATE TABLE IF NOT EXISTS lab_required (
 follow_up_id bigint NOT NULL REFERENCES follow_up_recommendations, test_id bigint NOT NULL REFERENCES lab_tests,
 PRIMARY KEY(follow_up_id,test_id)
);
CREATE INDEX IF NOT EXISTS lab_test_follow_up ON lab_required(test_id);
COMMIT;

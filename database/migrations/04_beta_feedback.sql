-- Only the separate beta Compose initialization mounts this file.
\set ON_ERROR_STOP on
DO $$ BEGIN
  IF current_database() <> 'madeasi_beta' OR current_user <> 'beta_init' THEN
    RAISE EXCEPTION 'Expected isolated beta database and initializer';
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS beta_feedback (
  id bigserial PRIMARY KEY,
  author_id bigint NOT NULL REFERENCES users(id),
  alias varchar(32) NOT NULL DEFAULT '',
  category varchar(32) NOT NULL CHECK (category IN ('UI_UX','PERFORMANCE','AUTHENTICATION','APPOINTMENT_BOOKING','HOSPITAL_DISCOVERY','DOCTOR_DISCOVERY','AI_TRIAGE','MOBILE_RESPONSIVENESS','OTHER')),
  overall smallint NOT NULL CHECK (overall BETWEEN 1 AND 5),
  design smallint NOT NULL CHECK (design BETWEEN 1 AND 5),
  usability smallint NOT NULL CHECK (usability BETWEEN 1 AND 5),
  performance smallint NOT NULL CHECK (performance BETWEEN 1 AND 5),
  mobile smallint NOT NULL CHECK (mobile BETWEEN 1 AND 5),
  description varchar(1000) NOT NULL DEFAULT '',
  suggestion varchar(1000) NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','UNDER_REVIEW','IN_PROGRESS','RESOLVED','CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS beta_feedback_author ON beta_feedback(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS beta_feedback_created ON beta_feedback(created_at DESC);
REVOKE DELETE ON ALL TABLES IN SCHEMA public FROM beta_app;
REVOKE INSERT, UPDATE ON audit_logs, doctors, hospitals, hospital_services, diagnostic_reports, health_records, payments FROM beta_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON beta_feedback TO beta_app;
GRANT USAGE,SELECT ON SEQUENCE beta_feedback_id_seq TO beta_app;

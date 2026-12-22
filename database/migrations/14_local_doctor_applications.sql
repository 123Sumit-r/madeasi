\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
 IF current_database()<>'mediqueue_db' OR to_regclass('hospital_status_history') IS NULL
 THEN RAISE EXCEPTION 'Expected local MADEASI after migration 13'; END IF;
END $$;

CREATE TABLE IF NOT EXISTS doctor_applications (
 user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 full_name varchar(150) NOT NULL,
 authority varchar(150), registration varchar(100), registered_year int,
 additional varchar(250), services varchar(500),
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN
 ('DRAFT','PENDING_VERIFICATION','UNDER_REVIEW','CHANGES_REQUESTED','APPROVED','REJECTED','SUSPENDED')),
 revision bigint NOT NULL DEFAULT 0, submitted_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status='DRAFT' OR (authority IS NOT NULL AND registration IS NOT NULL AND registered_year IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS doctor_credentials ON doctor_applications
 (regexp_replace(upper(authority),'[^A-Z0-9]','','g'),regexp_replace(upper(registration),'[^A-Z0-9]','','g'));
CREATE INDEX IF NOT EXISTS doctor_reviews ON doctor_applications(status,updated_at DESC);

-- A doctors row is the existing site-specific booking and queue identity.
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS association_status text NOT NULL DEFAULT 'ACTIVE'
 CHECK(association_status IN ('REQUESTED','PENDING_APPROVAL','ACTIVE','REJECTED','INACTIVE')),
 ADD COLUMN IF NOT EXISTS association_revision bigint NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS doctor_site ON doctors(user_id,hospital_id);
ALTER TABLE doctors DROP CONSTRAINT IF EXISTS doctors_user_id_key,
 DROP CONSTRAINT IF EXISTS doctors_medical_license_no_key;
CREATE INDEX IF NOT EXISTS doctor_license_lookup ON doctors(medical_license_no);
CREATE INDEX IF NOT EXISTS doctor_site_review ON doctors(hospital_id,association_status);

CREATE TABLE IF NOT EXISTS doctor_invitations (
 id bigserial PRIMARY KEY, hospital_id bigint NOT NULL REFERENCES hospitals(id),
 email varchar(255) NOT NULL, full_name varchar(150) NOT NULL, department varchar(120) NOT NULL,
 specialization varchar(120) NOT NULL, message varchar(500),
 token_hash char(64) UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '48 hours', used_at timestamptz,
 accepted_by bigint REFERENCES doctor_applications(user_id), revoked boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS open_doctor_invitation ON doctor_invitations(hospital_id,lower(email))
 WHERE used_at IS NULL AND NOT revoked;
CREATE TABLE IF NOT EXISTS doctor_documents (
 id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES doctor_applications(user_id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('registration','degree','specialty','experience','support1','support2')),
 media_type text NOT NULL CHECK(media_type IN ('application/pdf','image/png','image/jpeg')),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 5242880),
 revision bigint NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,kind,revision)
);
CREATE TABLE IF NOT EXISTS doctor_history (
 id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 doctor_id bigint REFERENCES doctors(id) ON DELETE CASCADE, actor_id bigint NOT NULL REFERENCES users(id),
 status text NOT NULL, reason varchar(1000) NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS doctor_timeline ON doctor_history(user_id,id DESC);

-- Legacy rows retain their historical eligibility and have no invented verification.
CREATE OR REPLACE VIEW operational_doctors AS
 SELECT d.id,d.user_id,d.hospital_id FROM doctors d
 JOIN hospitals h ON h.id=d.hospital_id JOIN users u ON u.id=d.user_id
 LEFT JOIN doctor_applications a ON a.user_id=u.id
 WHERE u.is_active AND u.role='DOCTOR' AND d.association_status='ACTIVE' AND h.is_active
 AND ((h.application_status='APPROVED' AND h.is_verified) OR (h.application_status IS NULL AND a.user_id IS NULL))
 AND (a.user_id IS NULL OR (u.email_verified_at IS NOT NULL AND a.status='APPROVED'));
COMMIT;

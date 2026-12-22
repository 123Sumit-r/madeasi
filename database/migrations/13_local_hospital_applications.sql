\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.email_verification_tokens') IS NULL THEN
        RAISE EXCEPTION 'Expected the original local MADEASI installation';
    END IF;
END $$;

-- NULL status preserves the original staff-provisioned directory and its owners.
ALTER TABLE hospitals
    ADD COLUMN IF NOT EXISTS established integer CHECK (established BETWEEN 1000 AND 9999),
    ADD COLUMN IF NOT EXISTS description text,
    ADD COLUMN IF NOT EXISTS website varchar(500),
    ADD COLUMN IF NOT EXISTS representative varchar(150),
    ADD COLUMN IF NOT EXISTS application_status varchar(24),
    ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
    ADD COLUMN IF NOT EXISTS status_at timestamptz,
    ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0;
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname='hospital_application_state' AND conrelid='hospitals'::regclass) THEN
        ALTER TABLE hospitals ADD CONSTRAINT hospital_application_state CHECK (
            application_status IS NULL OR (
                application_status IN ('DRAFT','PENDING_VERIFICATION','UNDER_REVIEW','CHANGES_REQUESTED','APPROVED','REJECTED','SUSPENDED')
                AND admin_user_id IS NOT NULL AND status_at IS NOT NULL
                AND (application_status='DRAFT' OR submitted_at IS NOT NULL)
                AND is_active=(application_status='APPROVED')
                AND is_verified=(application_status IN ('APPROVED','SUSPENDED'))
            )
        );
    END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS hospital_registration_key
    ON hospitals (regexp_replace(upper(registration_number),'[^A-Z0-9]','','g'));
CREATE UNIQUE INDEX IF NOT EXISTS hospital_applicant ON hospitals(admin_user_id) WHERE application_status IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS hospital_site ON hospitals(lower(trim(name)),pincode,lower(trim(address_line)))
    WHERE application_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS hospital_review ON hospitals(application_status,status_at DESC);

CREATE TABLE IF NOT EXISTS hospital_documents (
    hospital_id bigint REFERENCES hospitals(id) ON DELETE CASCADE,
    kind text CHECK(kind IN ('certificate','licence','authorization','support1','support2','support3')),
    media_type text NOT NULL CHECK(media_type IN ('image/jpeg','image/png','application/pdf')),
    content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 5242880),
    uploaded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(hospital_id,kind)
);
CREATE TABLE IF NOT EXISTS hospital_status_history (
    hospital_id bigint REFERENCES hospitals(id) ON DELETE RESTRICT,
    revision bigint NOT NULL,
    actor_id bigint NOT NULL REFERENCES users(id),
    status varchar(24) NOT NULL,
    reason varchar(1000) NOT NULL CHECK (length(trim(reason))>0),
    changed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(hospital_id,revision)
);
COMMIT;

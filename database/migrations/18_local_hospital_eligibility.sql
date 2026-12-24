\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL search_path=public;
DO $$ BEGIN
    IF current_database()<>'mediqueue_db' OR to_regclass('prescription_versions') IS NULL
        THEN RAISE EXCEPTION 'Expected local MADEASI after migration 17'; END IF;
END $$;

-- The verified identity belongs to the administrator, not the reception address.
-- No legacy or demonstration exception for new associations.
CREATE OR REPLACE VIEW association_hospitals AS
 SELECT h.id,h.admin_user_id FROM hospitals h JOIN users a ON a.id=h.admin_user_id
 WHERE h.application_status='APPROVED' AND h.is_active AND h.is_verified
   AND a.role='HOSPITAL_ADMIN' AND a.is_active AND a.email_verified_at IS NOT NULL;

CREATE OR REPLACE VIEW operational_doctors AS
 SELECT d.id,d.user_id,d.hospital_id FROM doctors d
 JOIN hospitals h ON h.id=d.hospital_id JOIN users u ON u.id=d.user_id
 LEFT JOIN doctor_applications a ON a.user_id=u.id
 WHERE u.is_active AND u.role='DOCTOR' AND d.association_status='ACTIVE' AND h.is_active
 AND (EXISTS (SELECT FROM association_hospitals e WHERE e.id=h.id)
      OR (h.application_status IS NULL AND a.user_id IS NULL))
 AND (a.user_id IS NULL OR (u.email_verified_at IS NOT NULL AND a.status='APPROVED'));
COMMIT;

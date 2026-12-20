\set ON_ERROR_STOP on
-- Local equivalent of 05/06. Keep the beta role checks and grants isolated.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
 IF current_database() <> 'mediqueue_db' OR to_regclass('public.users') IS NULL THEN
   RAISE EXCEPTION 'Expected the original MADEASI database';
 END IF;
END $$;
-- Email ownership is independent of users.is_verified. Leave all timestamps unset.

CREATE TABLE IF NOT EXISTS password_reset_tokens (
 id bigserial PRIMARY KEY,
 user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 email varchar(255) NOT NULL,
 token_hash char(64) NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 revoked boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS one_password_reset ON password_reset_tokens(user_id)
 WHERE used_at IS NULL AND NOT revoked;
CREATE INDEX IF NOT EXISTS reset_expiry ON password_reset_tokens(expires_at);
CREATE TABLE IF NOT EXISTS account_events (
 id bigserial PRIMARY KEY,
 user_id bigint REFERENCES users(id) ON DELETE SET NULL,
 event varchar(60) NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_version bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
 id bigserial PRIMARY KEY,
 user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 email_version bigint NOT NULL,
 token_hash char(64) NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 revoked boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS one_verification ON email_verification_tokens(user_id)
 WHERE used_at IS NULL AND NOT revoked;
CREATE INDEX IF NOT EXISTS verification_expiry ON email_verification_tokens(expires_at);

CREATE OR REPLACE FUNCTION invalidate_account_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.email IS DISTINCT FROM OLD.email THEN
   NEW.email_verified_at=NULL;
   NEW.email_version=OLD.email_version+1;
   UPDATE email_verification_tokens SET revoked=true WHERE user_id=OLD.id AND used_at IS NULL;
   UPDATE password_reset_tokens SET revoked=true WHERE user_id=OLD.id AND used_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER account_email_changed BEFORE UPDATE OF email ON users
 FOR EACH ROW EXECUTE FUNCTION invalidate_account_links();
COMMIT;

\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'madeasi_beta' OR current_user <> 'beta_init'
    OR to_regclass('public.beta_feedback') IS NULL THEN
   RAISE EXCEPTION 'Wrong account environment';
 END IF;
END $$;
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
GRANT SELECT,INSERT,UPDATE,DELETE ON password_reset_tokens TO beta_app;
GRANT INSERT ON account_events TO beta_app;
GRANT USAGE ON SEQUENCE password_reset_tokens_id_seq,account_events_id_seq TO beta_app;
COMMIT;

CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.email_otp_state (
  identifier text PRIMARY KEY,
  state jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);

ALTER TABLE private.email_otp_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.email_otp_state FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS email_otp_state_expiry_idx ON private.email_otp_state (expires_at);

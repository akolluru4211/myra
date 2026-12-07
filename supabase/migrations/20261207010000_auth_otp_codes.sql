-- ==============================================================================
-- SERVERLESS-SAFE OTP VERIFICATION STORE
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.auth_otp_codes (
  identifier TEXT PRIMARY KEY,
  hashed_otp TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  resend_available_at BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  locked_until BIGINT,
  purpose TEXT NOT NULL DEFAULT 'login',
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_otp_expires ON public.auth_otp_codes(expires_at);

ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_plan_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_plan_check CHECK (plan IN ('free', 'pro', 'premium'));
REVOKE INSERT, UPDATE, DELETE ON public.subscriptions FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.billing_settlement_queue (
  payment_id text PRIMARY KEY,
  order_id text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('pro', 'premium')),
  cycle text NOT NULL CHECK (cycle IN ('monthly', 'yearly')),
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  captured_at timestamptz NOT NULL DEFAULT now(),
  refunded_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid,
  settlement_id text
);
CREATE INDEX IF NOT EXISTS billing_settlement_queue_user_idx ON public.billing_settlement_queue (user_id, captured_at DESC);
ALTER TABLE public.billing_settlement_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_settlement_queue FROM PUBLIC, anon, authenticated;

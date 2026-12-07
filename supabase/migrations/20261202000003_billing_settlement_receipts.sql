ALTER TABLE public.billing_settlement_queue
  ADD COLUMN IF NOT EXISTS finance_receipt_id text,
  ADD COLUMN IF NOT EXISTS student_receipt_id text;

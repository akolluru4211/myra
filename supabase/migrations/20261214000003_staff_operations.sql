CREATE TABLE IF NOT EXISTS public.staff_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 kind text NOT NULL CHECK(kind IN ('candidate','leave','task','goal')),
 details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 reviewer uuid REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_entries_lookup ON public.staff_entries(kind, owner_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS staff_leave_dates ON public.staff_entries(owner_id,(details->>'startDate'),(details->>'endDate')) WHERE kind='leave' AND details->>'status' IN ('PENDING','APPROVED');
CREATE TABLE IF NOT EXISTS public.staff_payroll (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL REFERENCES auth.users(id),
 period date NOT NULL CHECK(extract(day FROM period)=1),
 base numeric(12,2) NOT NULL CHECK(base>=0),
 allowances numeric(12,2) NOT NULL CHECK(allowances>=0),
 deductions numeric(12,2) NOT NULL CHECK(deductions>=0 AND deductions<=base+allowances),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 paid_by uuid REFERENCES auth.users(id), paid_at timestamptz,
 UNIQUE(employee_id,period),
 CHECK(employee_id<>created_by AND employee_id IS DISTINCT FROM paid_by),
 CHECK((paid_at IS NULL)=(paid_by IS NULL))
);
ALTER TABLE public.staff_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_payroll ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_entries, public.staff_payroll FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS public.staff_assignments (
 employee_id uuid PRIMARY KEY REFERENCES auth.users(id),
 department text NOT NULL, designation text NOT NULL,
 assigned_by uuid NOT NULL REFERENCES auth.users(id), assigned_at timestamptz DEFAULT now()
);
ALTER TABLE public.staff_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_assignments FROM PUBLIC,anon,authenticated;

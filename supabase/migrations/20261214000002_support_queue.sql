CREATE TABLE IF NOT EXISTS public.support_inquiries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL, email text NOT NULL, category text NOT NULL, message text NOT NULL,
 destination_email text, status text NOT NULL DEFAULT 'NEW',
 assigned_to uuid, resolution_notes text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.staff_ticket_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL,
 ticket_id uuid NOT NULL, ticket_type text NOT NULL, decision text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_ticket_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.support_inquiries, public.staff_ticket_history FROM anon,authenticated,PUBLIC;

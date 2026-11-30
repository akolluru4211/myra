CREATE TABLE public.ai_staff_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  role_id text NOT NULL,
  brief text NOT NULL CHECK (char_length(brief) BETWEEN 1 AND 4000),
  status text NOT NULL CHECK (status IN ('running', 'review', 'failed', 'published')),
  output text,
  model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  published_at timestamptz,
  published_text text CHECK (char_length(published_text) BETWEEN 1 AND 4000),
  CHECK (status <> 'published' OR (role_id = 'social' AND published_text IS NOT NULL AND published_at IS NOT NULL))
);

CREATE INDEX ai_staff_runs_recent_idx ON public.ai_staff_runs (created_at DESC);
CREATE INDEX ai_staff_runs_published_idx ON public.ai_staff_runs (published_at DESC) WHERE status = 'published';
ALTER TABLE public.ai_staff_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_staff_runs FROM anon, authenticated;

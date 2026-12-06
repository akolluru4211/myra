CREATE TABLE IF NOT EXISTS public.student_broadcasts (
  id uuid PRIMARY KEY,
  sender_id text NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 600),
  artwork text NOT NULL CHECK (artwork IN ('myra', 'interview', 'none')),
  popup boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS student_broadcasts_created_at_idx
  ON public.student_broadcasts (created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS public.student_broadcast_reads (
  student_id text NOT NULL,
  broadcast_id uuid NOT NULL REFERENCES public.student_broadcasts(id) ON DELETE CASCADE,
  PRIMARY KEY (student_id, broadcast_id)
);

ALTER TABLE public.student_broadcasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_broadcast_reads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_broadcasts, public.student_broadcast_reads FROM anon, authenticated;

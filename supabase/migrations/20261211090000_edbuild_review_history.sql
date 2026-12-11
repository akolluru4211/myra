CREATE TABLE IF NOT EXISTS public.edbuild_review_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES public.edbuild_groups(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('submitted','resubmitted','reviewed','revision_requested','approved')),
  at timestamptz NOT NULL DEFAULT now(),
  feedback text,
  notes text
);
ALTER TABLE public.edbuild_review_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.edbuild_review_history FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS edbuild_review_history_group ON public.edbuild_review_history (group_id, at DESC, id DESC);

INSERT INTO public.edbuild_review_history (group_id, event, at, feedback)
SELECT id, CASE status WHEN 'REJECTED' THEN 'revision_requested' WHEN 'APPROVED' THEN 'approved' ELSE 'reviewed' END,
       reviewed_at, reviewer_feedback
FROM public.edbuild_groups g
WHERE reviewed_at IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM public.edbuild_review_history h WHERE h.group_id = g.id AND h.event IN ('reviewed', 'revision_requested', 'approved')
);

INSERT INTO public.edbuild_review_history (group_id, event, at)
SELECT id, 'submitted', submitted_at FROM public.edbuild_groups g
WHERE submitted_at IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM public.edbuild_review_history h WHERE h.group_id = g.id AND h.event = 'submitted'
);

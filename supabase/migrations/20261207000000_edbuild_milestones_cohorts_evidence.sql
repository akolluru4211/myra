-- ==============================================================================
-- EDBUILD GUIDED PROJECTS, MILESTONES, COHORTS, AND CREDIBLE EVIDENCE SCHEMA
-- ==============================================================================

-- 1. Lightweight Cohort Management Table
CREATE TABLE IF NOT EXISTS public.edbuild_cohorts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  brief_id TEXT NOT NULL,
  problem_statement TEXT NOT NULL,
  deadline TIMESTAMPTZ,
  join_code TEXT UNIQUE NOT NULL,
  organizer_id UUID NOT NULL,
  organizer_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_edbuild_cohorts_join_code ON public.edbuild_cohorts(join_code);
CREATE INDEX IF NOT EXISTS idx_edbuild_cohorts_organizer ON public.edbuild_cohorts(organizer_id);

-- 2. Extend edbuild_groups with guided brief, milestones, definition of done, cohort & structured review
ALTER TABLE public.edbuild_groups
  ADD COLUMN IF NOT EXISTS brief_id TEXT,
  ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES public.edbuild_cohorts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS definition_of_done JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS milestones JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS first_milestone_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS review_checks JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS reviewer_feedback TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_edbuild_groups_cohort ON public.edbuild_groups(cohort_id);

-- 3. Extend edbuild_members with individual contribution & skills
ALTER TABLE public.edbuild_members
  ADD COLUMN IF NOT EXISTS individual_contribution TEXT,
  ADD COLUMN IF NOT EXISTS contribution_skills TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS contribution_updated_at TIMESTAMPTZ;

-- 4. Ensure career_evidence exists and extend it to link credibly to EdBuild team projects without duplicates
CREATE TABLE IF NOT EXISTS public.career_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  type TEXT NOT NULL DEFAULT 'project',
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  date TEXT,
  evidence_url TEXT,
  skills TEXT[] DEFAULT '{}',
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'portfolio', 'resume')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.career_evidence
  ADD COLUMN IF NOT EXISTS edbuild_group_id UUID REFERENCES public.edbuild_groups(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_self_reported BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS individual_contribution TEXT,
  ADD COLUMN IF NOT EXISTS reviewer_feedback TEXT,
  ADD COLUMN IF NOT EXISTS review_checks JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS demo_url TEXT;

CREATE INDEX IF NOT EXISTS idx_career_evidence_user ON public.career_evidence(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_career_evidence_user_group
  ON public.career_evidence(user_id, edbuild_group_id)
  WHERE edbuild_group_id IS NOT NULL;

-- 5. Ensure performance_events exists for idempotent funnel analytics
CREATE TABLE IF NOT EXISTS public.performance_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  metrics_payload JSONB DEFAULT '{}'::jsonb,
  evidence_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_perf_events_user_created ON public.performance_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_perf_events_type ON public.performance_events(event_type);

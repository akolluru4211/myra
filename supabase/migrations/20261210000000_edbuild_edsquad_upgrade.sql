-- EdWorld Co. — EdBuild & EdSquad Production Upgrade Migration
-- Non-destructive additive schema for Projects, Kanban Tasks, Milestones, Feedback, Resources, Squads, Roles, Applications, Invitations, Notifications & Activity Logs.

CREATE TABLE IF NOT EXISTS public.edbuild_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  squad_id uuid,
  name text NOT NULL,
  short_description text NOT NULL,
  problem_statement text NOT NULL DEFAULT '',
  proposed_solution text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Software',
  required_skills text[] NOT NULL DEFAULT '{}'::text[],
  tech_stack text[] NOT NULL DEFAULT '{}'::text[],
  stage text NOT NULL DEFAULT 'Idea',
  team_size integer NOT NULL DEFAULT 4 CHECK (team_size >= 1 AND team_size <= 50),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  github_url text,
  demo_url text,
  deadline timestamptz,
  progress_pct integer NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
  is_published_to_portfolio boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_edbuild_projects_owner ON public.edbuild_projects(owner_id);
CREATE INDEX IF NOT EXISTS idx_edbuild_projects_visibility_stage ON public.edbuild_projects(visibility, stage);
CREATE INDEX IF NOT EXISTS idx_edbuild_projects_category ON public.edbuild_projects(category);

CREATE TABLE IF NOT EXISTS public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  contribution_summary text DEFAULT '',
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_project_member UNIQUE (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_user ON public.project_members(user_id);

CREATE TABLE IF NOT EXISTS public.project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'in_review', 'completed')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  assignee_id uuid,
  deadline timestamptz,
  position integer NOT NULL DEFAULT 0,
  comments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_project_status ON public.project_tasks(project_id, status);

CREATE TABLE IF NOT EXISTS public.project_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  due_date timestamptz,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_milestones_project ON public.project_milestones(project_id);

CREATE TABLE IF NOT EXISTS public.project_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  feedback_type text NOT NULL DEFAULT 'product_idea'
    CHECK (feedback_type IN ('product_idea', 'ui_design', 'prototype', 'technical', 'research', 'startup_validation')),
  content text NOT NULL,
  replies jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_helpful boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_feedback_project ON public.project_feedback(project_id);

CREATE TABLE IF NOT EXISTS public.project_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  url text NOT NULL,
  resource_type text NOT NULL DEFAULT 'link',
  added_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_resources_project ON public.project_resources(project_id);

CREATE TABLE IF NOT EXISTS public.saved_projects (
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, project_id)
);

CREATE TABLE IF NOT EXISTS public.squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT 'Hackathons',
  required_skills text[] NOT NULL DEFAULT '{}'::text[],
  available_roles text[] NOT NULL DEFAULT '{}'::text[],
  max_team_size integer NOT NULL DEFAULT 5 CHECK (max_team_size >= 1 AND max_team_size <= 50),
  university_preference text DEFAULT '',
  collaboration_mode text NOT NULL DEFAULT 'remote' CHECK (collaboration_mode IN ('remote', 'in_person', 'hybrid')),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  linked_project_id uuid REFERENCES public.edbuild_projects(id) ON DELETE SET NULL,
  announcements jsonb NOT NULL DEFAULT '[]'::jsonb,
  discussions jsonb NOT NULL DEFAULT '[]'::jsonb,
  resources jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Earlier releases used created_by and access_type. Preserve their privacy.
ALTER TABLE public.squads
  ADD COLUMN IF NOT EXISTS owner_id uuid,
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'Hackathons',
  ADD COLUMN IF NOT EXISTS required_skills text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS available_roles text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS max_team_size integer NOT NULL DEFAULT 5 CHECK (max_team_size >= 1 AND max_team_size <= 50),
  ADD COLUMN IF NOT EXISTS university_preference text DEFAULT '',
  ADD COLUMN IF NOT EXISTS collaboration_mode text NOT NULL DEFAULT 'remote' CHECK (collaboration_mode IN ('remote', 'in_person', 'hybrid')),
  ADD COLUMN IF NOT EXISTS visibility text CHECK (visibility IN ('public','private')),
  ADD COLUMN IF NOT EXISTS linked_project_id uuid REFERENCES public.edbuild_projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS announcements jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS discussions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS resources jsonb NOT NULL DEFAULT '[]'::jsonb;
DO $compat$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='squads' AND column_name='created_by') THEN
    UPDATE public.squads SET owner_id = created_by WHERE owner_id IS NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='squads' AND column_name='access_type') THEN
    UPDATE public.squads SET visibility = CASE WHEN access_type = 'public' THEN 'public' ELSE 'private' END WHERE visibility IS NULL;
  END IF;
END $compat$;
UPDATE public.squads SET visibility = 'private' WHERE visibility IS NULL;
ALTER TABLE public.squads ALTER COLUMN visibility SET NOT NULL, ALTER COLUMN visibility SET DEFAULT 'private';

CREATE INDEX IF NOT EXISTS idx_squads_owner ON public.squads(owner_id);
CREATE INDEX IF NOT EXISTS idx_squads_visibility ON public.squads(visibility);

CREATE TABLE IF NOT EXISTS public.squad_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id uuid NOT NULL REFERENCES public.squads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_squad_member UNIQUE (squad_id, user_id)
);

ALTER TABLE public.squad_members DROP CONSTRAINT IF EXISTS squad_members_role_check;
ALTER TABLE public.squad_members ADD CONSTRAINT squad_members_role_check
  CHECK (role IN ('leader', 'co_lead', 'member', 'owner', 'admin'));

CREATE INDEX IF NOT EXISTS idx_squad_members_user ON public.squad_members(user_id);

CREATE TABLE IF NOT EXISTS public.squad_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id uuid NOT NULL REFERENCES public.squads(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  skills text[] NOT NULL DEFAULT '{}'::text[],
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.squad_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id uuid REFERENCES public.squads(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.edbuild_projects(id) ON DELETE CASCADE,
  applicant_id uuid NOT NULL,
  role_title text NOT NULL DEFAULT 'Member',
  intro text NOT NULL DEFAULT '',
  skills text[] NOT NULL DEFAULT '{}'::text[],
  portfolio_url text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_squad_pending_app
  ON public.squad_applications(squad_id, applicant_id)
  WHERE squad_id IS NOT NULL AND status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_pending_app
  ON public.squad_applications(project_id, applicant_id)
  WHERE project_id IS NOT NULL AND status = 'pending';

CREATE TABLE IF NOT EXISTS public.squad_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_id uuid NOT NULL REFERENCES public.squads(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL,
  invitee_id uuid NOT NULL,
  role_title text NOT NULL DEFAULT 'Member',
  message text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_squad_pending_invite
  ON public.squad_invitations(squad_id, invitee_id)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  link text DEFAULT '/dashboard',
  is_read boolean NOT NULL DEFAULT false,
  dedupe_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user ON public.user_notifications(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_notifications_dedupe
  ON public.user_notifications(user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.collab_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('project', 'squad')),
  entity_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_collab_activity_entity ON public.collab_activity_logs(entity_type, entity_id, created_at DESC);

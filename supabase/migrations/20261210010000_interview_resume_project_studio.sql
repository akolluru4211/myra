-- =============================================================================
-- EdWorld Co. — AI Mock Interview, ATS Resume & Project Studio Upgrade
-- Safe additive migration preserving all existing tables & student data
-- =============================================================================

-- 1. Extend interview_sessions
ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS target_role TEXT DEFAULT 'Software Engineer',
  ADD COLUMN IF NOT EXISTS experience_level TEXT DEFAULT 'Fresher / Entry',
  ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS duration_minutes INTEGER DEFAULT 15,
  ADD COLUMN IF NOT EXISTS preferred_language TEXT DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS target_company TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS persona TEXT DEFAULT 'Technical Lead',
  ADD COLUMN IF NOT EXISTS resume_id UUID NULL,
  ADD COLUMN IF NOT EXISTS job_description TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'created',
  ADD COLUMN IF NOT EXISTS current_question_index INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_interview_sessions_user ON public.interview_sessions (user_id, created_at DESC);

-- 2. Interview Answers, Reports, Transcripts, Coding Submissions, Improvement Roadmaps
CREATE TABLE IF NOT EXISTS public.interview_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  question_index INTEGER NOT NULL DEFAULT 0,
  question_text TEXT NOT NULL,
  question_type TEXT DEFAULT 'technical',
  answer_text TEXT NOT NULL DEFAULT '',
  is_follow_up BOOLEAN NOT NULL DEFAULT false,
  follow_up_question TEXT NULL,
  duration_seconds INTEGER DEFAULT 0,
  ai_feedback JSONB NOT NULL DEFAULT '{}'::jsonb,
  score NUMERIC NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interview_answers_session ON public.interview_answers (session_id, question_index);

CREATE TABLE IF NOT EXISTS public.interview_transcripts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL, -- 'ai_interviewer' | 'candidate' | 'system'
  content TEXT NOT NULL,
  timestamp_ms BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interview_transcripts_session ON public.interview_transcripts (session_id, created_at);

CREATE TABLE IF NOT EXISTS public.interview_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  overall_score NUMERIC NOT NULL DEFAULT 0,
  rubric_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  strong_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  missed_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  areas_of_improvement JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT NOT NULL DEFAULT '',
  disclaimer TEXT NOT NULL DEFAULT 'AI practice assessment only — not an employer hiring decision.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interview_reports_user ON public.interview_reports (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.coding_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  problem_title TEXT NOT NULL DEFAULT '',
  source_code TEXT NOT NULL,
  stdout TEXT DEFAULT '',
  stderr TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ran', -- 'ran' | 'submitted' | 'error'
  passed_tests INTEGER DEFAULT 0,
  total_tests INTEGER DEFAULT 0,
  execution_time_ms INTEGER NULL,
  memory_kb INTEGER NULL,
  ai_review JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coding_submissions_session ON public.coding_submissions (session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.improvement_roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NULL REFERENCES public.interview_sessions(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  horizon_days INTEGER NOT NULL DEFAULT 7, -- 7 | 15 | 30
  target_role TEXT NOT NULL DEFAULT 'Software Engineer',
  title TEXT NOT NULL DEFAULT 'Interview Improvement Roadmap',
  tasks JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{ day, topic, exercise, codingChallenge, resource, completed }]
  progress_pct INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_improvement_roadmaps_user ON public.improvement_roadmaps (user_id, created_at DESC);

-- 3. Extend resumes & resume_analyses + add versions, job_match_reports, templates, share_links
ALTER TABLE public.resumes
  ADD COLUMN IF NOT EXISTS template_id TEXT DEFAULT 'fresher',
  ADD COLUMN IF NOT EXISTS is_primary BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_ats_score INTEGER NULL,
  ADD COLUMN IF NOT EXISTS source_file_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS export_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_resumes_user ON public.resumes (user_id, updated_at DESC);

ALTER TABLE public.resume_analyses
  ADD COLUMN IF NOT EXISTS breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS readability_score INTEGER NULL,
  ADD COLUMN IF NOT EXISTS disclaimer TEXT NOT NULL DEFAULT 'Estimated ATS compatibility assessment only; does not guarantee shortlisting.';

CREATE TABLE IF NOT EXISTS public.resume_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id UUID NOT NULL REFERENCES public.resumes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  target_role TEXT DEFAULT '',
  template_id TEXT DEFAULT 'fresher',
  content JSONB NOT NULL,
  change_note TEXT DEFAULT 'Auto-saved snapshot',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resume_versions_resume ON public.resume_versions (resume_id, version_number DESC);

CREATE TABLE IF NOT EXISTS public.job_match_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id UUID NOT NULL REFERENCES public.resumes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_role TEXT DEFAULT '',
  job_description TEXT NOT NULL,
  match_score INTEGER NOT NULL DEFAULT 0,
  matching_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_job_match_reports_resume ON public.job_match_reports (resume_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.resume_share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id UUID NOT NULL REFERENCES public.resumes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resume_share_links_token ON public.resume_share_links (token);

CREATE TABLE IF NOT EXISTS public.resume_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  layout_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.resume_templates (id, name, category, description, layout_config)
VALUES
  ('fresher', 'Fresher ATS Classic', 'Fresher', 'Single-column layout highlighting education, skills, and academic projects.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('internship', 'Internship Ready', 'Internship', 'Compact layout prioritizing coursework, internships, and technical skills.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('software-engineer', 'Software Engineer', 'Software Engineer', 'Clean engineering layout focusing on impact bullets, stack, and systems.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('ai-ml', 'AI / ML Engineer', 'AI/ML Engineer', 'Highlights ML frameworks, publications, benchmarks, and model deployments.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('cybersecurity', 'Cybersecurity Analyst', 'Cybersecurity', 'Emphasizes security certifications, labs, vulnerability audits, and tooling.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('data-science', 'Data Science', 'Data Science', 'Structured for data pipelines, statistical modeling, and analytics impact.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('research', 'Research Student', 'Research Student', 'Academic CV structure for publications, research projects, and grants.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('founder', 'Startup Founder', 'Startup Founder', 'Outcome-driven summary of products launched, traction, and leadership.', '{"columns":1,"font":"Inter"}'::jsonb),
  ('experienced', 'Experienced Professional', 'Experienced Professional', 'Chronological leadership and architecture impact for multi-year roles.', '{"columns":1,"font":"Inter"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- 4. Project Studio tables (integrating with edbuild_projects)
CREATE TABLE IF NOT EXISTS public.project_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  edbuild_project_id UUID NULL REFERENCES public.edbuild_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  project_type TEXT NOT NULL DEFAULT 'Personal',
  problem_statement TEXT DEFAULT '',
  objectives TEXT DEFAULT '',
  proposed_solution TEXT DEFAULT '',
  tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  architecture_notes TEXT DEFAULT '',
  implementation_details TEXT DEFAULT '',
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  challenges TEXT DEFAULT '',
  results TEXT DEFAULT '',
  future_improvements TEXT DEFAULT '',
  github_url TEXT NULL,
  github_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  demo_url TEXT NULL,
  demo_video_url TEXT NULL,
  screenshots JSONB NOT NULL DEFAULT '[]'::jsonb,
  team_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  individual_contribution TEXT DEFAULT '',
  readme_markdown TEXT DEFAULT '',
  report_sections JSONB NOT NULL DEFAULT '{}'::jsonb,
  diagrams JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{ id, type, title, mermaidCode }]
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_documents_user ON public.project_documents (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_documents_published ON public.project_documents (is_published, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.project_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_document_id UUID NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL DEFAULT 0,
  dimensions JSONB NOT NULL DEFAULT '{}'::jsonb,
  suggestions JSONB NOT NULL DEFAULT '[]'::jsonb,
  demonstrated_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  disclaimer TEXT NOT NULL DEFAULT 'AI evaluation for practice and documentation guidance — not an independent certification.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_evaluations_doc ON public.project_evaluations (project_document_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.project_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_document_id UUID NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL, -- 'github_commit' | 'screenshot' | 'demo_link' | 'test_result' | 'report' | 'mentor_feedback' | 'team_contribution'
  title TEXT NOT NULL,
  url TEXT NULL,
  summary TEXT DEFAULT '',
  verification_level TEXT NOT NULL DEFAULT 'evidence_supported', -- 'self_reported' | 'evidence_supported' | 'independently_reviewed'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_evidence_doc ON public.project_evidence (project_document_id);

CREATE TABLE IF NOT EXISTS public.project_skill_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_document_id UUID NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  skill_name TEXT NOT NULL,
  verification_level TEXT NOT NULL DEFAULT 'self_reported', -- 'self_reported' | 'evidence_supported' | 'independently_reviewed'
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_skill_mappings_doc ON public.project_skill_mappings (project_document_id);

CREATE TABLE IF NOT EXISTS public.github_connections (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  github_username TEXT NOT NULL,
  access_token_encrypted TEXT NULL,
  avatar_url TEXT NULL,
  scopes TEXT DEFAULT 'public_repo',
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.portfolio_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_document_id UUID NULL REFERENCES public.project_documents(id) ON DELETE SET NULL,
  edbuild_project_id UUID NULL REFERENCES public.edbuild_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  github_url TEXT NULL,
  demo_url TEXT NULL,
  is_public BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_portfolio_entries_user ON public.portfolio_entries (user_id, created_at DESC);

-- 5. Common AI Usage Logs & User Consents
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  module TEXT NOT NULL, -- 'interview' | 'resume' | 'project_studio'
  operation TEXT NOT NULL,
  prompt_version TEXT NOT NULL DEFAULT 'v1',
  model TEXT NOT NULL DEFAULT '',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'success', -- 'success' | 'error' | 'unavailable'
  error_message TEXT NULL,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_module ON public.ai_usage_logs (module, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL, -- 'interview_audio_video' | 'resume_ai_processing'
  granted BOOLEAN NOT NULL DEFAULT false,
  retention_days INTEGER NOT NULL DEFAULT 30,
  consent_text TEXT NOT NULL DEFAULT '',
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_consents_user ON public.user_consents (user_id, consent_type, granted_at DESC);

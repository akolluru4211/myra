-- =============================================================================
-- EdWorld Co. — Phase 1 Foundation Migration
-- student_preferences, myra_conversations, myra_messages
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.student_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  onboarding_skipped BOOLEAN NOT NULL DEFAULT false,
  notification_prefs JSONB NOT NULL DEFAULT '{"classes":true,"assignments":true,"exams":true,"attendance":true,"community":true,"events":true,"opportunities":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.myra_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Myra Chat',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_myra_conversations_user ON public.myra_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.myra_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.myra_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  quick_action TEXT NULL,
  model_used TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_myra_messages_conv ON public.myra_messages (conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.business_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company text NOT NULL CHECK (length(company) BETWEEN 1 AND 80),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 400),
  url text NOT NULL CHECK (url LIKE 'https://%' AND length(url)<=2048),
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','withdrawn')),
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reviewer_id IS DISTINCT FROM owner_id)
);
ALTER TABLE public.business_ads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_ads FROM anon, authenticated, PUBLIC;
CREATE INDEX IF NOT EXISTS business_ads_owner ON public.business_ads(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS business_ads_status ON public.business_ads(status,expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS business_ads_unique ON public.business_ads(owner_id,title,md5(url),expires_at) WHERE status IN ('pending','approved');


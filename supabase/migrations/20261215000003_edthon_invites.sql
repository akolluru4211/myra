begin;
alter table public.edthon_entries
  add column if not exists team_name text,
  add column if not exists deck_review text check(deck_review in ('pending','approved','revise')),
  add column if not exists deck_version integer not null default 0,
  add column if not exists reviewer_id uuid,
  add column if not exists reviewed_at timestamptz;
create table if not exists public.edthon_members (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.edthon_entries(id) on delete cascade,
  event_id uuid not null references public.edthon_events(id),
  email text not null check(email=lower(email)),
  user_id uuid references auth.users(id),
  full_name text, institution text, verified_at timestamptz,
  sent_at timestamptz, attempted_at timestamptz,
  unique(entry_id,email),unique(event_id,user_id)
);
alter table public.edthon_members enable row level security;
revoke all on public.edthon_members from anon,authenticated,public;
commit;

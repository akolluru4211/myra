begin;
create table if not exists public.edthon_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  description text not null check (char_length(description) between 1 and 5000),
  venue text not null check (char_length(venue) between 1 and 200),
  event_date date not null,
  price_paise integer not null check (price_paise between 0 and 10000000),
  is_visible boolean not null default false,
  created_at timestamptz not null default now()
);


alter table public.edthon_events enable row level security;
revoke all on public.edthon_events from public, anon, authenticated;
create table if not exists public.edthon_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.edthon_events(id),
  user_id uuid not null references auth.users(id),
  amount integer not null check(amount between 0 and 10000000),
  link_id text unique,
  payment_id text unique,
  registered_at timestamptz,
  refunded_at timestamptz,
  unique(event_id,user_id),
  check(registered_at is null or amount=0 or (payment_id is not null and link_id is not null))
);
alter table public.edthon_entries enable row level security;
revoke all on public.edthon_entries from public, anon, authenticated;
create index if not exists edthon_entries_user on public.edthon_entries(user_id);
commit;


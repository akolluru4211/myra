create table public.edthon_events (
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
revoke all on public.edthon_events from anon, authenticated;
grant select on public.edthon_events to anon, authenticated;
grant insert on public.edthon_events to authenticated;
grant update (is_visible) on public.edthon_events to authenticated;
create policy "Read visible EdThon events" on public.edthon_events for select to anon, authenticated using (is_visible or public.is_admin());
create policy "Admins create hidden EdThon drafts" on public.edthon_events for insert to authenticated with check (public.is_admin() and not is_visible);
create policy "Admins manage EdThon visibility" on public.edthon_events for update to authenticated using (public.is_admin()) with check (public.is_admin());

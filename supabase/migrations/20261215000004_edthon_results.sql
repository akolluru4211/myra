begin;
alter table public.edthon_entries
  add column if not exists final_result text check(final_result in ('winner','participation')),
  add column if not exists decided_by uuid references auth.users(id),
  add column if not exists decided_at timestamptz;
alter table public.edthon_members
  add column if not exists certificate_message_id text,
  add column if not exists certificate_attempted_at timestamptz;
commit;

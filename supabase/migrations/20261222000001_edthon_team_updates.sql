alter table public.edthon_members
  add column if not exists joined_notice_attempted_at timestamptz,
  add column if not exists joined_notice_message_id text;

alter table public.edthon_entries
  add column if not exists team_contributions jsonb not null default '[]'::jsonb
  check (jsonb_typeof(team_contributions) = 'array' and jsonb_array_length(team_contributions) <= 4);

alter table public.edthon_events
  add column slide_deadline timestamptz,
  add column project_deadline timestamptz,
  add column announcement text check (length(announcement) <= 1500),
  add column announcement_at timestamptz,
  add constraint edthon_phase_order check (
    (slide_deadline is null or slide_deadline <= coalesce(project_deadline, ends_at))
    and (project_deadline is null or project_deadline <= ends_at)
  );
alter table public.edthon_entries
  add column deck_filename text,
  add column deck_received_at timestamptz,
  add column project_version integer not null default 0,
  add column mentor_notes text;

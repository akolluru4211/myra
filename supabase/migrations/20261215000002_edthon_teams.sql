begin;
alter table public.edthon_events
  add column if not exists starts_at timestamptz,
  add column if not exists ends_at timestamptz,
  add column if not exists poster text,
  add column if not exists team_size integer check(team_size between 2 and 10);
alter table public.edthon_entries
  add column if not exists teammates text[],
  add column if not exists deck bytea check(octet_length(deck)<=4194304),
  add column if not exists deck_type text check(deck_type in ('ppt','pptx')),
  add column if not exists project_url text check(project_url is null or deck is not null),
  add column if not exists submitted_at timestamptz;
insert into public.edthon_events
(id,title,description,venue,event_date,price_paise,registration_deadline,starts_at,ends_at,team_size,poster,is_visible)
values ('2e42bff1-4563-44de-859b-5ab001232027','EdThon 2027',
'Build a working solution to a real problem in 24 hours. One lead registers for the team and submits the slides and project link.',
'Online','2027-01-23',0,'2027-01-23 18:00+05:30','2027-01-23 18:00+05:30','2027-01-24 18:00+05:30',4,'/edthon-jan-2027.png',true)
on conflict(id) do nothing;
commit;

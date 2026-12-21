alter table public.edthon_entries add column if not exists problem_id text
  check (problem_id ~ '^PS(0[1-9]|1[0-8])$');

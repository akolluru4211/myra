alter table public.edthon_events
  add column if not exists terms text check (length(terms)<=10000),
  add column if not exists problem_pdf bytea check (octet_length(problem_pdf)<=786432),
  add column if not exists registration_deadline timestamptz check
    (registration_deadline < ((event_date+1)::timestamp at time zone 'Asia/Kolkata'));

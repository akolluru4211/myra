alter table public.edthon_members
  add column if not exists phone text,
  add column if not exists area text;

-- Existing registrations remain intact. New confirmations validate these fields
-- in the server action. Invitation placeholders are intentionally nullable.
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.edthon_members'::regclass and conname='edthon_member_phone_length') then
    alter table public.edthon_members add constraint edthon_member_phone_length check (phone is null or length(phone) between 7 and 25);
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.edthon_members'::regclass and conname='edthon_member_area_length') then
    alter table public.edthon_members add constraint edthon_member_area_length check (area is null or length(area) between 2 and 120);
  end if;
end $$;

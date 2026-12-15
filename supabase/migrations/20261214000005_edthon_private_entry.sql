-- A private event remains restricted even when the invitee closes their account.
alter table public.edthon_events add column if not exists invitee_id uuid;

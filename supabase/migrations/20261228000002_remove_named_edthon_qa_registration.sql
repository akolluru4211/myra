-- Remove only the explicitly retired QA registration, never its student account.
-- Its private recovery export is held outside Git. Related QA records use FK cascades.
do $cleanup$
declare
  qa record;
  other_entries jsonb;
  user_ids jsonb;
  profile_ids jsonb;
  removed integer;
begin
  perform set_config('lock_timeout','5s',true);
  select * into qa from public.edthon_entries
    where id='ac1a84a4-e4cf-45c9-b923-0daa4ee42bcf' for update;
  if not found then return; end if;
  if qa.team_name is distinct from 'QA Career Passport verification 20261227'
    or qa.event_id is distinct from '2e42bff1-4563-44de-859b-5ab001232027'::uuid then
    raise exception 'Target does not match the retired QA registration';
  end if;
  if coalesce(to_jsonb(qa)->>'payment_id','')<>'' then
    raise exception 'A paid registration requires separate financial review';
  end if;
  if (select count(*) from public.edthon_members where entry_id=qa.id)<>1
    or exists(select 1 from public.edthon_members where entry_id=qa.id and user_id is distinct from qa.user_id) then
    raise exception 'QA team membership changed; inspect before removing';
  end if;
  if not exists(select 1 from auth.users where id=qa.user_id)
    or not exists(select 1 from public.profiles where id=qa.user_id) then
    raise exception 'The student account must remain intact';
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb)
    into other_entries from public.edthon_entries r where r.id<>qa.id;
  select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into user_ids from auth.users;
  select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into profile_ids from public.profiles;

  delete from public.edthon_entries where id=qa.id;
  get diagnostics removed=row_count;
  if removed<>1 then raise exception 'Expected to remove exactly one QA registration'; end if;
  if other_entries is distinct from (select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) from public.edthon_entries r) then
    raise exception 'Unrelated registration changed; cleanup rolled back';
  end if;
  if user_ids is distinct from (select coalesce(jsonb_agg(id order by id),'[]'::jsonb) from auth.users)
    or profile_ids is distinct from (select coalesce(jsonb_agg(id order by id),'[]'::jsonb) from public.profiles) then
    raise exception 'Account set changed; cleanup rolled back';
  end if;
end $cleanup$;

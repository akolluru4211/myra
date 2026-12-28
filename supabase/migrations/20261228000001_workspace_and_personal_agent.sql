alter table public.freelance_profiles add column if not exists conduct_accepted_at timestamptz;
update storage.buckets set public=false,file_size_limit=5242880,allowed_mime_types=array['application/pdf','image/png','image/jpeg'] where id='freelance-private';
alter table public.freelance_projects add column if not exists deliverables text;
alter table public.freelance_projects add column if not exists mentor_scope text;
alter table public.freelance_projects add column if not exists previous_status text;
alter table public.freelance_projects add column if not exists request_key uuid;
create unique index if not exists freelance_request_retry on public.freelance_projects(client_id,request_key);
alter table public.freelance_projects drop constraint if exists freelance_projects_status_check;
alter table public.freelance_projects add constraint freelance_projects_status_check check(status in
 ('submitted','under review','assigned','in progress','delivered','revision requested','completed','cancelled','disputed'));
create table if not exists public.freelance_admin_audit (
 id uuid primary key default gen_random_uuid(), actor_id uuid not null, action text not null, target text,
 created_at timestamptz not null default now()
);
create table if not exists public.edworld_workspace_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 workspace text not null check(workspace in ('student','freelancer')), updated_at timestamptz not null default now()
);
create table if not exists public.myra_personal_tasks (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 160), detail text not null default '' check(length(detail)<=2000),
 area text not null check(area in ('study','career','project','gig','personal')),
 due_date date, completed_at timestamptz, archived_at timestamptz, request_key uuid not null,
 created_at timestamptz not null default now(), unique(user_id,request_key)
);
create index if not exists myra_tasks_owner on public.myra_personal_tasks(user_id,created_at desc) where archived_at is null;
do $$ declare t text; begin
 foreach t in array array['freelance_admin_audit','edworld_workspace_preferences','myra_personal_tasks'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from anon, authenticated',t);
 end loop;
end $$;

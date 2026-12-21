create schema if not exists edworld_private;
revoke all on schema edworld_private from public, anon, authenticated;
create table if not exists edworld_private.event_viewers (
  email text primary key,
  password_hash text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  failures int not null default 0,
  window_start timestamptz not null default now(),
  session_digest text unique,
  expires_at timestamptz,
  disabled boolean not null default false
);
revoke all on edworld_private.event_viewers from public, anon, authenticated;

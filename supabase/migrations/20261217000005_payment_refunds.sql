-- Record signed provider refund events without treating partial refunds as full refunds.
create table if not exists public.edworld_payment_refunds (
 refund_id text primary key, scope text not null check(scope in ('learning','freelance')),
 payment_id text not null, amount bigint not null check(amount>0), received_at timestamptz not null default now()
);
create index if not exists edworld_refunds_payment on public.edworld_payment_refunds(scope,payment_id);
alter table public.edworld_payment_refunds enable row level security;
revoke all on public.edworld_payment_refunds from anon, authenticated;

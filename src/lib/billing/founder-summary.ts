import { resolveVerifiedSession } from "@/lib/auth/verified-session";
import { hasAdminRole } from "@/lib/auth/admin-role";
import { queryDb } from "@/lib/db-server";

export async function founderAccess(token?: string) {
  const session = await resolveVerifiedSession(token);
  if (!session) return 401;
  const { rows: [profile] } = await queryDb(
    "select role, to_jsonb(p)->'is_suspended' as suspended, to_jsonb(p)->>'status' as status from public.profiles p where id=$1",
    [session.userId]
  );
  if (!profile || profile.suspended || profile.status?.toUpperCase() === "SUSPENDED") return 403;
  return hasAdminRole(profile.role) || profile.role?.toUpperCase() === "EXECUTIVE" ? 200 : 403;
}

// Gross receipts only. Provider fees, payroll and cash reserves require a separate ledger.
export async function founderSummary() {
  const { rows: [row] } = await queryDb(`
    select
      (select count(*)::int from auth.users where deleted_at is null) as accounts,
      (select count(*)::int from public.edthon_entries
        where registered_at is not null and refunded_at is null) as entrants,
      (select coalesce(sum(amount),0)::text from public.edthon_entries
        where registered_at is not null and refunded_at is null) as fees,
      (select count(*)::int from public.billing_settlement_queue
        where confirmed_at is null and refunded_at is null) as pending,
      (select coalesce(sum(amount_paise),0)::text from public.billing_settlement_queue
        where confirmed_at is not null and refunded_at is null) as confirmed
  `);
  return { accounts: row.accounts, entrants: row.entrants, pending: row.pending,
    confirmed: Number(row.confirmed)/100, fees: Number(row.fees)/100 };
}

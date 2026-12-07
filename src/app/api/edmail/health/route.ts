import { NextResponse } from "next/server";
import { edMailDb } from "@/lib/edmail/edmail-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const outboundConfigured = Boolean(process.env.RESEND_API_KEY?.startsWith("re_"));
  const inboundConfigured = Boolean(
    (process.env.EDMAIL_WEBHOOK_SECRET || process.env.RESEND_WEBHOOK_SECRET)?.startsWith("whsec_")
  );
  let database = false;
  try {
    const tables = ["edmail_mailboxes", "edmail_messages", "edmail_attachments", "edmail_delivery_logs"];
    const checks = await Promise.all(tables.map(table =>
      edMailDb().from(table).select("id", { head: true }).limit(1)
    ));
    database = checks.every(check => !check.error);
  } catch {
    // Keep runtime configuration and credentials out of the response.
  }
  return NextResponse.json({
    status: database && outboundConfigured && inboundConfigured ? "configured" : "incomplete",
    database, outboundConfigured, inboundConfigured,
  }, { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

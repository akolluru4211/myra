import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { workspace } from "@/lib/auth/workspace";
import { edthonSender, edthonReply } from "@/lib/edthon-mail";
import { sendEmailNotification, PRIMARY_ADMIN_EMAIL } from "@/lib/email-service";
import { renderBrandedEmailHtml } from "@/lib/email-templates";
import { queryDb } from "@/lib/db-server";

export const dynamic = "force-dynamic";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


async function verifyAdminClearance(_req: NextRequest): Promise<boolean> {
  return Boolean(await workspace("admin"));
}

export async function GET(req: NextRequest) {
  try {
    const isAuthorized = await verifyAdminClearance(req);
    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Forbidden: Platform administrator clearance required." },
        { status: 403 }
      );
    }

    // 1. Fetch audience stats
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, role, career_stage, onboarding_completed, email");

    const allProfiles = profiles || [];
    const students = allProfiles.filter(p => !p.career_stage || p.career_stage === "STUDENT" || p.role === "STUDENT" || p.career_stage === "college");
    const onboardedStudents = students.filter(s => s.onboarding_completed);

    // 2. Fetch past bulk mail broadcasts
    const { data: logs } = await supabase
      .from("system_audit_logs")
      .select("*")
      .ilike("action", "EMAIL_DISPATCH_BULK%")
      .order("created_at", { ascending: false })
      .limit(10);

    const hasResendKey = Boolean(
      process.env.RESEND_API_KEY &&
      !process.env.RESEND_API_KEY.includes("placeholder") &&
      !process.env.RESEND_API_KEY.includes("your-key")
    );

    const {rows: events} = await queryDb("select id,title from public.edthon_events order by created_at desc limit 100");
    return NextResponse.json({
      success: true,
      events,
      counts: {
        allStudents: students.length,
        onboardedStudents: onboardedStudents.length,
        totalUsers: allProfiles.length,
      },
      hasResendKey,
      recentBroadcasts: logs || [],
    });
  } catch (err: any) {
    console.error("[Bulk Mail GET Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to load audience telemetry." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const isAuthorized = await verifyAdminClearance(req);
    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Forbidden: Platform administrator clearance required to dispatch bulk emails." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      audience = "all_students", // "all_students" | "onboarded_students" | "all_users" | "test_admin"
      subject,
      headline,
      message,
      ctaLabel,
      ctaUrl,
      isTest = false,
      eventId,
    } = body;

    if (typeof subject !== "string" || typeof message !== "string" || !subject.trim() || !message.trim()) {
      return NextResponse.json({ error: "Subject and Message body are required." }, { status: 400 });
    }

    // Sanitize URLs to prevent javascript: or data: injection
    let safeCtaUrl: string | undefined = undefined;
    if (ctaUrl && typeof ctaUrl === "string") {
      const trimmed = ctaUrl.trim();
      if (trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("/")) {
        safeCtaUrl = trimmed;
      }
    }

    if (!["all_students", "onboarded_students", "all_users", "edthon", "edthon_missing", "test_admin"].includes(audience) || typeof subject !== "string" || subject.length > 200 || typeof message !== "string" || message.length > 10000) return NextResponse.json({error:"Invalid message or audience."},{status:400});
    // 1. Resolve recipients
    let recipientEmails: string[] = [];

    if (isTest || audience === "test_admin") {
      return NextResponse.json({success:false,error:"No matching recipients."},{status:422});
    } else if (audience.startsWith("edthon")) {
      if (typeof eventId !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(eventId)) return NextResponse.json({error:"Select an EdThon."},{status:400});
      const {rows} = await queryDb<{email:string}>(`select distinct lower(a.email) as email
        from public.edthon_entries r
        join auth.users a on (a.id=r.user_id or exists(select 1 from public.edthon_members m where m.entry_id=r.id and m.user_id=a.id and m.verified_at is not null))
        where r.event_id=$1 and r.registered_at is not null and r.refunded_at is null
          and a.deleted_at is null
          and (a.banned_until is null or a.banned_until<=now())
          and ($2=false or (r.id<>'08be4929-7a98-48cf-aae6-75d53e771ce4'::uuid and exists(
            select 1 from public.edthon_members own where own.entry_id=r.id and own.user_id=a.id
            and (nullif(trim(own.phone),'') is null or nullif(trim(own.area),'') is null))))`,[eventId,audience==="edthon_missing"]);
      recipientEmails = rows.map(row=>row.email);
    } else {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("email, career_stage, role, onboarding_completed");

      const allProfiles = profiles || [];

      if (audience === "all_students") {
        recipientEmails = allProfiles
          .filter(p => !p.career_stage || p.career_stage === "STUDENT" || p.role === "STUDENT" || p.career_stage === "college")
          .map(p => p.email)
          .filter((e): e is string => Boolean(e && e.includes("@")));
      } else if (audience === "onboarded_students") {
        recipientEmails = allProfiles
          .filter(p => (!p.career_stage || p.career_stage === "STUDENT") && p.onboarding_completed)
          .map(p => p.email)
          .filter((e): e is string => Boolean(e && e.includes("@")));
      } else {
        // All users
        recipientEmails = allProfiles
          .map(p => p.email)
          .filter((e): e is string => Boolean(e && e.includes("@")));
      }
    }

    if (recipientEmails.length === 0) {
      return NextResponse.json({error:"No matching recipients."},{status:422});
    }

    const cleanHeadline = escapeHtml(headline || subject);
    const cleanMessage = escapeHtml(message);
    const cleanCtaLabel = ctaLabel ? escapeHtml(ctaLabel) : "";

    // Format clean HTML body for inclusion in shared branded layout
    // Message supports paragraphs separated by newlines
    const paragraphs = cleanMessage
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(Boolean)
      .map(p => `<p style="margin: 0 0 16px; font-size: 15px; line-height: 1.65; color: #334155;">${p.replace(/\n/g, "<br/>")}</p>`)
      .join("\n");

    const formattedBodyHtml = `
      <div style="color: #334155;">
        ${paragraphs}
      </div>
    `;

    const fullBrandedEmail = renderBrandedEmailHtml({
      previewText: subject,
      title: cleanHeadline,
      contentHtml: formattedBodyHtml,
      ctaText: cleanCtaLabel || undefined,
      ctaUrl: safeCtaUrl || undefined,
      footerNote: "You received this official community broadcast as a registered member of EdWorld Co.",
    });

    // 2. Batch dispatch via Resend SDK
    // To handle Resend limits, batch into slices of 50
    recipientEmails = Array.from(new Set(recipientEmails.map(email=>email.toLowerCase())));
    const BATCH_SIZE = 1;
    let deliveredCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < recipientEmails.length; i += BATCH_SIZE) {
      const chunk = recipientEmails.slice(i, i + BATCH_SIZE);
      try {
        const result = await sendEmailNotification({
          from: audience.startsWith("edthon") ? edthonSender : undefined,
          replyTo: audience.startsWith("edthon") ? edthonReply : undefined,
          to: chunk.length === 1 ? chunk[0] : chunk,
          bcc: [PRIMARY_ADMIN_EMAIL],
          subject,
          html: fullBrandedEmail,
          category: "newsletter",
          metadata: {
            bulkBatchIndex: Math.floor(i / BATCH_SIZE) + 1,
            audience,
            isTest,
          }
        });
        if (!result.success || result.isMock) throw new Error(result.error || "Mail was not accepted by Resend.");
        deliveredCount += chunk.length;
      } catch (err: any) {
        errors.push(err.message || "Failed dispatch for chunk");
      }
    }

    // 3. Log bulk campaign to audit trail
    await supabase.from("system_audit_logs").insert({
      action: isTest ? "EMAIL_DISPATCH_BULK_TEST" : "EMAIL_DISPATCH_BULK_STUDENTS",
      actor_id: "admin",
      metadata: {
        subject,
        headline,
        audience,
        recipientCount: deliveredCount,
        isTest,
        errors: errors.length > 0 ? errors : undefined,
        timestamp: new Date().toISOString(),
      }
    });

    return NextResponse.json({
      success: errors.length === 0,
      errors,
      error: errors.length ? `${deliveredCount} messages accepted; ${errors.length} failed. Do not resend to everyone without checking the accepted messages.` : undefined,
      deliveredCount,
      audience,
      isTest,
      notice: isTest
        ? `Test preview sent successfully to ${PRIMARY_ADMIN_EMAIL}`
        : `Resend accepted ${deliveredCount} messages. Inbox delivery is not yet confirmed.`,
    });
  } catch (err: any) {
    console.error("[Bulk Mail POST Error]:", err);
    return NextResponse.json({ error: err.message || "Failed to dispatch bulk email." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db-server";
import { workspace } from "@/lib/auth/workspace";
import { sendEmailNotification } from "@/lib/email-service";
import { renderBrandedEmailHtml } from "@/lib/email-templates";

export const dynamic = "force-dynamic";

export interface AdminTicket {
  id: string;
  type: "inquiry" | "report" | "ugc_review";
  title: string;
  category: string;
  sourceEmail?: string;
  authorName?: string;
  description: string;
  status: "NEW" | "IN_PROGRESS" | "RESOLVED" | "CLOSED" | "APPROVED" | "REJECTED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  assignedTo?: string;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
  rawPayload?: any;
}

export async function GET(req: NextRequest) {
  try {
    if (!await workspace("staff")) return NextResponse.json({error:"Staff only"},{status:403});
    let unavailableSources = 0;
    const tickets: AdminTicket[] = [];

    // 1. Fetch User Inquiries from support_inquiries
    try {
      const {rows: inquiries} = await queryDb("SELECT * FROM public.support_inquiries ORDER BY created_at DESC LIMIT 50");

      if (inquiries && inquiries.length > 0) {
        inquiries.forEach((inq: any) => {
          tickets.push({
            id: inq.id,
            type: "inquiry",
            title: `[${inq.category || "General Support"}] Inquiry from ${inq.name || "User"}`,
            category: inq.category || "General Support",
            authorName: inq.name || "Visitor / User",
            description: inq.message || "No message content",
            status: (inq.status || "NEW").toUpperCase(),
            priority: inq.category?.includes("Grievance") || inq.category?.includes("Privacy") ? "HIGH" : "MEDIUM",
            assignedTo: inq.assigned_to,
            resolutionNotes: inq.resolution_notes,
            createdAt: inq.created_at,
            updatedAt: inq.updated_at || inq.created_at,
          });
        });
      }
    } catch (e) {
      unavailableSources++;
      console.warn("[Fetch support_inquiries note]:", e);
    }

    // 2. Fetch Safety & Content Reports from user_reports
    try {
      const {rows: reports} = await queryDb("SELECT * FROM public.user_reports ORDER BY created_at DESC LIMIT 50");

      if (reports && reports.length > 0) {
        reports.forEach((rep: any) => {
          tickets.push({
            id: rep.id,
            type: "report",
            title: `🚨 Report: ${rep.category || "Content Violation"} (Target: ${rep.reported_id || rep.target_id || "Account"})`,
            category: rep.category || "Violation",
            authorName: `Reporter (${rep.reporter_id || "Anonymous"})`,
            description: `Reason: ${rep.reason || "Policy Violation"}\nDetails: ${rep.details || "No additional text"}`,
            status: rep.status==="INVESTIGATING"?"IN_PROGRESS":rep.status==="DISMISSED"?"CLOSED":rep.status==="RESOLVED"?"RESOLVED":"NEW",
            priority: "URGENT",
            assignedTo: rep.assigned_to,
            resolutionNotes: rep.admin_notes,
            createdAt: rep.created_at,
            updatedAt: rep.updated_at || rep.created_at,
          });
        });
      }
    } catch (e) {
      unavailableSources++;
      console.warn("[Fetch user_reports note]:", e);
    }

    // 3. Fetch Pending UGC Moderation items from interview_experiences
    try {
      const {rows: ugcItems}=await queryDb("SELECT * FROM public.interview_experiences WHERE moderation_status='pending' ORDER BY created_at DESC LIMIT 30");

      if (ugcItems && ugcItems.length > 0) {
        ugcItems.forEach((ugc: any) => {
          tickets.push({
            id: ugc.id,
            type: "ugc_review",
            title: `Review Interview Archive: ${ugc.company} - ${ugc.role}`,
            category: "UGC Moderation",
            authorName: `Author (${!ugc.is_anonymous && ugc.user_id || "Candidate"})`,
            description: ugc.overall_notes || "Interview breakdown submission pending editorial review.",
            status: "NEW",
            priority: "MEDIUM",
            createdAt: ugc.created_at,
            updatedAt: ugc.created_at,
          });
        });
      }
    } catch (e) {
      unavailableSources++;
      console.warn("[Fetch interview_experiences note]:", e);
    }

    // Sort all tickets newest first
    tickets.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (unavailableSources===3) throw new Error("Ticket sources unavailable");
    return NextResponse.json({
      unavailableSources, success: true,
      count: tickets.length,
      openCount: tickets.filter((t) => t.status === "NEW" || t.status === "IN_PROGRESS").length,
      resolvedCount: tickets.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED" || t.status === "APPROVED").length,
      tickets,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: "Failed to load tickets" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await workspace("staff");
    if (!actor) return NextResponse.json({error:"Staff only"},{status:403});
    const userId = actor.id;
    const body = await req.json();
    const { ticketId, ticketType, status, resolutionNotes } = body;

    if (!ticketId || !status) {
      return NextResponse.json({ success: false, error: "Missing ticketId or status." }, { status: 400 });
    }

    const normStatus = String(status).toUpperCase();
    if (!["inquiry","report","ugc_review"].includes(ticketType) ||
        !(ticketType === "ugc_review" ? ["APPROVED","REJECTED"] : ["NEW","IN_PROGRESS","RESOLVED","CLOSED"]).includes(normStatus))
      return NextResponse.json({error:"Invalid ticket decision"},{status:400});

    if (typeof ticketId !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticketId) ||
        (resolutionNotes != null && (typeof resolutionNotes !== "string" || resolutionNotes.length>4000))) {
      return NextResponse.json({error:"Invalid ticket or notes"},{status:400});
    }
    const change = ticketType==="inquiry" ?
      "UPDATE public.support_inquiries SET status=$2,resolution_notes=$3,assigned_to=$4,updated_at=now() WHERE id=$1 AND status NOT IN ('RESOLVED','CLOSED') RETURNING id,email" :
      ticketType==="report" ?
      "UPDATE public.user_reports SET status=CASE $2 WHEN 'NEW' THEN 'PENDING' WHEN 'IN_PROGRESS' THEN 'INVESTIGATING' WHEN 'RESOLVED' THEN 'RESOLVED' ELSE 'DISMISSED' END,admin_notes=$3 WHERE id=$1 AND status IN ('PENDING','INVESTIGATING') RETURNING id,NULL::text AS email" :
      "UPDATE public.interview_experiences SET moderation_status=lower($2),updated_at=now() WHERE id=$1 AND moderation_status='pending' RETURNING id,$3::text AS notes,NULL::text AS email";
    const {rows}=await queryDb<{email:string|null}>(
      "WITH changed AS ("+change+"), logged AS (INSERT INTO public.staff_ticket_history(actor_id,ticket_id,ticket_type,decision) SELECT $4,id,$5,$2 FROM changed RETURNING ticket_id) SELECT email FROM changed JOIN logged ON ticket_id=id",
      [ticketId,normStatus,resolutionNotes || null,userId,ticketType]);
    if (!rows.length) return NextResponse.json({error:"Ticket missing or already closed"},{status:409});
    const inq=rows[0];
    if (ticketType==="inquiry") {
      if (inq?.email && (normStatus === "RESOLVED" || normStatus === "CLOSED")) {
        const emailHtml = renderBrandedEmailHtml({
          previewText: `Your inquiry regarding support has been resolved.`,
          title: "Your Support Request Has Been Resolved",
          contentHtml: `
            <p>Hi <strong>there</strong>,</p>
            <p>Our support & compliance team has reviewed and resolved your inquiry (Ticket: <code>#${ticketId.slice(0, 8)}</code>).</p>
            ${resolutionNotes ? `
              <div style="background-color: #F4F6FB; border: 1px solid #E8ECF2; border-radius: 16px; padding: 18px; margin: 20px 0;">
                <div style="font-size: 11px; font-weight: 700; color: #8E95A5; text-transform: uppercase;">Resolution Summary</div>
                <div style="font-size: 14px; color: #13141B; margin-top: 6px; line-height: 1.6;">${String(resolutionNotes).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")}</div>
              </div>
            ` : ""}
            <p>If you have further questions or require additional assistance, please reply to this email or visit our help center.</p>
          `,
          ctaText: "Open EdWorld Platform",
          ctaUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://edworld.co.in"}/contact`,
        });

        await sendEmailNotification({
          to: inq.email,
          subject: `[Resolved] Support Request #${ticketId.slice(0, 8)}: EdWorld Co`,
          html: emailHtml,
          category: "contact",
        });
      }
    }
    return NextResponse.json({
      success: true,
      message: `Ticket #${ticketId.slice(0, 8)} updated to ${normStatus}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: "Failed to update ticket" }, { status: 500 });
  }
}

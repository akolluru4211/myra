import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { edMailDb } from "@/lib/edmail/edmail-db";
import { sanitizeEmailHtml } from "@/lib/edmail/edmail-service";
import crypto from "crypto";
import { Resend } from "resend";

export const dynamic = "force-dynamic";

/**
 * Validates Svix cryptographic webhook signatures if webhook secret is configured.
 */
function verifySvixSignature(rawBody: string, req: NextRequest): boolean {
  const secret = process.env.EDMAIL_WEBHOOK_SECRET || process.env.RESEND_WEBHOOK_SECRET;
  if (!secret?.startsWith("whsec_")) return false;

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return false;
  }

  // Prevent replay attacks (5 minutes tolerance)
  const timestampNum = parseInt(svixTimestamp, 10);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestampNum) || Math.abs(now - timestampNum) > 300) {
    return false;
  }

  try {
    const toSign = `${svixId}.${svixTimestamp}.${rawBody}`;
    const cleanSecret = secret.startsWith("whsec_") ? secret.substring(6) : secret;
    const key = Buffer.from(cleanSecret, "base64");
    const computed = crypto.createHmac("sha256", key).update(toSign).digest("base64");
    const expectedSignatures = svixSignature.split(" ").map(sig => sig.replace(/^v1,/, ""));
    return expectedSignatures.includes(computed);
  } catch {
    return false;
  }
}

/**
 * Inbound Webhook handler for external emails delivered to @edworld.co.in
 * Supports Resend Webhook signatures & payload structures with deduplication.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();

    if (!verifySvixSignature(rawBody, req)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    // Determine event ID for deduplication
    const eventId = req.headers.get("svix-id")!;
    const eventType = payload?.type || payload?.event;
    if (!["email.received", "email.inbound", "email.delivered", "email.bounced", "email.failed"].includes(eventType)) {
      return NextResponse.json({ success: true });
    }

    // 1. Check for duplicate webhook event (Deduplication)
    const { data: existingLog, error: logError } = await edMailDb()
      .from("edmail_delivery_logs")
      .select("id")
      .eq("provider", "resend")
      .eq("event_id", eventId)
      .maybeSingle();

    if (logError) throw logError;
    if (existingLog) {
      return NextResponse.json({ success: true, notice: "Duplicate event suppressed (idempotent)." });
    }

    // 2. Handle Delivery Status Updates (email.delivered, email.bounced, etc.)
    if (eventType === "email.delivered" || eventType === "email.bounced" || eventType === "email.failed") {
      const providerMsgId = payload.data?.email_id || payload.data?.id;
      if (providerMsgId) {
        const newStatus = eventType === "email.delivered" ? "delivered" : eventType === "email.bounced" ? "bounced" : "failed";
        const { error: updateError } = await edMailDb()
          .from("edmail_messages")
          .update({
            delivery_status: newStatus,
            delivery_error: payload.data?.error || null,
            updated_at: new Date().toISOString(),
          })
          .eq("provider_message_id", providerMsgId)
          .eq("direction", "outbound");
        if (updateError) throw updateError;
      }

      const { error: deliveryError } = await edMailDb().from("edmail_delivery_logs").insert({
        provider: "resend",
        event_id: eventId,
        event_type: eventType,
        recipient: payload.data?.to?.[0] || "",
        payload,
      });

      return NextResponse.json({ success: true, processed: eventType });
    }

    if (eventType === "email.received") {
      const eventData = payload.data;
      const emailId = eventData?.email_id;
      if (typeof emailId !== "string") {
        return NextResponse.json({ error: "Missing received email ID" }, { status: 400 });
      }
      const resend = new Resend(process.env.RESEND_API_KEY);
      const { data, error } = await resend.emails.receiving.get(emailId);
      if (error || !data) throw new Error("Could not retrieve received email");
      const attachments = [];
      for (const attachment of eventData.attachments ?? []) {
        const result = await resend.emails.receiving.attachments.get({ emailId, id: attachment.id });
        if (result.error || !result.data) throw new Error("Could not retrieve received attachment");
        if (result.data.size > 15 * 1024 * 1024) {
          attachments.push({ ...attachment, size: result.data.size });
          continue;
        }
        const response = await fetch(result.data.download_url, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error("Could not download received attachment");
        const bytes = Buffer.from(await response.arrayBuffer());
        attachments.push({ ...attachment, size: bytes.length, content: bytes.toString("base64") });
      }
      payload = { ...eventData, ...data, id: emailId, attachments };
    } else if (eventType !== "email.inbound") {
      return NextResponse.json({ success: true });
    }

    // 3. Handle Real Inbound Email
    const recipientAddresses = [payload.to, payload.cc, payload.bcc].flat()
      .filter((address): address is string => typeof address === "string")
      .map(address => (address.match(/<([^>]+)>/)?.[1] || address).trim().toLowerCase());
    const toRecipients = Array.from(new Set(recipientAddresses));
    const sender = payload.from || payload.sender || "unknown@external.com";
    const senderMatch = sender.match(/^(.*?)\s*<([^>]+)>$/);
    const fromAddress = senderMatch?.[2] || sender;
    const fromName = payload.from_name || senderMatch?.[1] || fromAddress.split("@")[0];
    const subject = payload.subject || "(No Subject)";
    const bodyText = payload.text || "";
    const bodyHtml = payload.html || "";

    const { data: mailboxes, error: mailboxError } = toRecipients.length
      ? await edMailDb().from("edmail_mailboxes").select("id, address")
          .in("address", toRecipients).eq("status", "ready")
      : { data: [], error: null };
    if (mailboxError) throw mailboxError;

    // Categorize with automated tags (Study, Certificates, Student Offers)
    const labels: string[] = [];
    const lowerSub = subject.toLowerCase();
    const lowerBody = bodyText.toLowerCase();

    if (lowerSub.includes("offer") || lowerSub.includes("discount") || lowerSub.includes("perk") || lowerSub.includes("deal") || lowerBody.includes("student discount")) {
      labels.push("Student Offers");
    }
    if (lowerSub.includes("cert") || lowerSub.includes("completion") || lowerSub.includes("badge") || lowerSub.includes("credential") || lowerBody.includes("certificate of")) {
      labels.push("Certificates");
    }
    if (lowerSub.includes("course") || lowerSub.includes("assignment") || lowerSub.includes("syllabus") || lowerSub.includes("lecture") || lowerSub.includes("notes") || lowerBody.includes("study material")) {
      labels.push("Study");
    }

    // Determine thread ID or synthesize one from subject
    const normalizedSubject = subject.replace(/^(re|fwd|fw):\s*/gi, "").trim();
    const threadId = `thread_${Buffer.from(normalizedSubject).toString("base64").substring(0, 20)}`;

    const snippet = (bodyText || subject).slice(0, 140);

    const db = await getDbPool().connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [eventId]);
      const prior = await db.query(
        "SELECT 1 FROM public.edmail_delivery_logs WHERE provider = 'resend' AND event_id = $1",
        [eventId]
      );
      if (prior.rowCount) {
        await db.query("COMMIT");
        return NextResponse.json({ success: true, duplicate: true });
      }

      let lastMessageId: string | null = null;
      for (const mailbox of mailboxes || []) {
        const result = await db.query(
          `INSERT INTO public.edmail_messages (mailbox_id, thread_id, provider_message_id,
            direction, folder, from_address, from_name, to_addresses, subject, snippet,
            body_text, body_html, labels, delivery_status, received_at)
           VALUES ($1,$2,$3,'inbound','inbox',$4,$5,$6,$7,$8,$9,$10,$11,'delivered',now())
           RETURNING id`,
          [mailbox.id, threadId, payload.id || null, fromAddress, fromName, [mailbox.address],
            subject, snippet, bodyText, sanitizeEmailHtml(bodyHtml, false), labels]
        );
        lastMessageId = result.rows[0].id;

        for (const attachment of Array.isArray(payload.attachments) ? payload.attachments : []) {
          const content = attachment.content || attachment.data || null;
          const size = attachment.size || attachment.byte_size ||
            (typeof content === "string" ? Buffer.byteLength(content, "base64") : 0);
          await db.query(
            `INSERT INTO public.edmail_attachments
              (message_id, mailbox_id, filename, content_type, byte_size, content_base64, scan_status)
             VALUES ($1,$2,$3,$4,$5,$6,'pending')`,
            [lastMessageId, mailbox.id, attachment.filename || attachment.name || "attachment.dat",
              attachment.content_type || attachment.type || "application/octet-stream", size, content]
          );
        }
      }
      const event = lastMessageId ? "inbound.delivered" : "inbound.rejected_unknown_mailbox";
      await db.query(
        `INSERT INTO public.edmail_delivery_logs
          (provider,event_id,event_type,recipient,message_id,payload)
         VALUES ('resend',$1,$2,$3,$4,$5)`,
        [eventId, event, mailboxes?.[0]?.address || toRecipients[0] || "", lastMessageId,
          JSON.stringify({ providerMessageId: payload.id || null, mailboxCount: mailboxes?.length ?? 0 })]
      );
      await db.query("COMMIT");
      return NextResponse.json({ success: true, delivered: mailboxes?.length ?? 0 });
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  } catch (err: any) {
    console.error("EdMail webhook processing failed", err?.code || err?.name);
    return NextResponse.json({ error: "Failed to process inbound webhook" }, { status: 500 });
  }
}

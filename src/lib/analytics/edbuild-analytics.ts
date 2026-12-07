import { getDbPool } from "@/lib/db-server";

export type EdBuildAnalyticsEventType =
  | "edbuild_brief_selected"
  | "edbuild_first_milestone_completed"
  | "edbuild_team_submitted"
  | "edbuild_evidence_created";

/**
 * Records idempotent EdBuild funnel analytics into `public.performance_events`.
 * - Keeps project content, submission notes, and student feedback OUT of analytics events.
 * - Deduplicates per team (for milestone & team submission) and per student (for brief & evidence creation)
 *   so refreshes or double-clicks never inflate completion counts.
 */
export async function trackEdBuildEvent(params: {
  eventType: EdBuildAnalyticsEventType;
  userId: string;
  groupId?: string | null;
  briefId?: string | null;
  cohortId?: string | null;
}): Promise<{ recorded: boolean; deduplicated?: boolean }> {
  const { eventType, userId, groupId, briefId, cohortId } = params;
  if (!userId) return { recorded: false };

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    // 1. Determine deduplication scope
    if (eventType === "edbuild_first_milestone_completed" || eventType === "edbuild_team_submitted") {
      if (!groupId) return { recorded: false };
      const existing = await client.query(
        `SELECT 1 FROM public.performance_events
         WHERE event_type = $1 AND metrics_payload->>'group_id' = $2
         LIMIT 1;`,
        [eventType, groupId]
      );
      if (existing.rows.length > 0) {
        return { recorded: false, deduplicated: true };
      }
    } else if (eventType === "edbuild_evidence_created") {
      if (!groupId) return { recorded: false };
      const existing = await client.query(
        `SELECT 1 FROM public.performance_events
         WHERE event_type = $1 AND user_id = $2::uuid AND metrics_payload->>'group_id' = $3
         LIMIT 1;`,
        [eventType, userId, groupId]
      );
      if (existing.rows.length > 0) {
        return { recorded: false, deduplicated: true };
      }
    } else if (eventType === "edbuild_brief_selected") {
      if (!briefId) return { recorded: false };
      const existing = await client.query(
        `SELECT 1 FROM public.performance_events
         WHERE event_type = $1 AND user_id = $2::uuid AND metrics_payload->>'brief_id' = $3
         LIMIT 1;`,
        [eventType, userId, briefId]
      );
      if (existing.rows.length > 0) {
        return { recorded: false, deduplicated: true };
      }
    }

    // 2. Insert safe, content-free telemetry record
    const safePayload: Record<string, string> = {};
    if (groupId) safePayload.group_id = groupId;
    if (briefId) safePayload.brief_id = briefId;
    if (cohortId) safePayload.cohort_id = cohortId;

    const titles: Record<EdBuildAnalyticsEventType, string> = {
      edbuild_brief_selected: "Selected EdBuild Project Brief",
      edbuild_first_milestone_completed: "Completed First Project Milestone",
      edbuild_team_submitted: "Submitted Team Project Demo",
      edbuild_evidence_created: "Added Project to Career Evidence",
    };

    await client.query(
      `INSERT INTO public.performance_events (
         user_id, event_type, source, title, metrics_payload, evidence_text, created_at
       ) VALUES ($1::uuid, $2, 'EDBUILD', $3, $4::jsonb, NULL, NOW());`,
      [userId, eventType, titles[eventType], JSON.stringify(safePayload)]
    );

    return { recorded: true };
  } catch (err) {
    console.warn("[EdBuild Analytics Warning]:", err);
    return { recorded: false };
  } finally {
    client.release();
  }
}

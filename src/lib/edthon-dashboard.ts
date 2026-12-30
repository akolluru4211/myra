import { queryDb } from "@/lib/db-server";

export interface EdThonProgress {
  entry_id: string;
  team_name: string;
  lead: boolean;
  registered_at: string | Date | null;
  refunded_at: string | Date | null;
  uploaded: boolean;
  deck_review: string | null;
  submitted: boolean;
  final_result: string | null;
  slide_deadline?: Date | null;
  deck_filename?: string | null;
  deck_received_at?: Date | null;
  deck_version?: number;
  project_version?: number;
  submitted_at?: Date | null;
  roster: { id: string; name: string; verified: boolean; lead: boolean; self: boolean }[];
}

export function nextEdThonStep(entry: EdThonProgress, endsAt: string | Date | null, now = Date.now()) {
  const submission = "/ed-thon/2027#submission";
  if (entry.refunded_at) return { title: "Registration refunded", detail: "This entry is no longer active.", label: "View registration", href: "/ed-thon/2027#registration" };
  if (entry.final_result) return { title: entry.final_result === "winner" ? "Winner confirmed" : "Review complete", detail: "Your result is recorded. View feedback and your contribution record.", label: "View feedback & passport", href: "/ed-thon/career" };
  if (entry.submitted) return { title: "Project submitted", detail: "Your project is with the reviewers. Record the work you personally contributed.", label: "Record my contribution", href: "/ed-thon/career" };
  if (endsAt && Date.parse(String(endsAt)) <= now) return { title: "Submission window closed", detail: "The project deadline has passed. Existing submissions are kept.", label: "View submission status", href: submission };
  if (!entry.registered_at) return { title: "Team verification pending", detail: "Each invited teammate must confirm their own details before the team is enrolled.", label: entry.lead ? "Manage invitations" : "View team status", href: entry.lead ? "/ed-thon/2027#team-contacts" : "/ed-thon/2027#team" };
  if (entry.deck_review === "approved") return { title: "Slides approved", detail: entry.lead ? "Add your GitHub repository or Vercel deployment link." : "Your team lead can now submit the project link.", label: entry.lead ? "Submit project link" : "View submission status", href: submission };
  if ((!entry.uploaded || entry.deck_review === "revise") && entry.slide_deadline && new Date(entry.slide_deadline).getTime() <= now) return { title: "Slide deadline passed", detail: "Contact the organisers if you need help with your presentation.", label: "View submission status", href: submission };
  if (entry.deck_review === "revise") return { title: "Slide changes requested", detail: entry.lead ? "Upload a revised presentation for another review." : "Your team lead needs to upload revised slides.", label: entry.lead ? "Upload revised slides" : "View submission status", href: submission };
  if (entry.uploaded) return { title: "Slides under review", detail: "Wait for organiser approval before submitting the project link.", label: "View submission status", href: submission };
  return { title: "Ready for your slides", detail: entry.lead ? "Upload a PPT, PPTX or PDF presentation to begin review." : "Your team lead submits the presentation for the team.", label: entry.lead ? "Upload presentation" : "View submission status", href: submission };
}

/** Team progress is visible only to its lead or an already verified member. */
export async function readEdThonProgress(userId: string, eventId: string): Promise<EdThonProgress | null> {
  const { rows: [entry] } = await queryDb(`select r.id as entry_id,r.team_name,r.user_id=$1 as lead,
    e.slide_deadline,r.deck_filename,r.deck_received_at,r.deck_version,r.project_version,r.submitted_at,r.registered_at,r.refunded_at,r.deck is not null as uploaded,r.deck_review,
    r.project_url is not null as submitted,r.final_result,
    coalesce((select jsonb_agg(jsonb_build_object('id',m.id,
      'name',coalesce(nullif(trim(m.full_name),''),case when r.user_id=$1 then m.email else 'Invited teammate' end),
      'verified',m.verified_at is not null,'lead',coalesce(m.user_id=r.user_id,false),
      'self',coalesce(m.user_id=$1,false)) order by (m.user_id=r.user_id) desc nulls last,m.email)
      from public.edthon_members m where m.entry_id=r.id),'[]'::jsonb) as roster
    from public.edthon_entries r join public.edthon_events e on e.id=r.event_id
    where r.event_id=$2 and e.is_visible and (e.invitee_id is null or e.invitee_id=$1)
    and (r.user_id=$1 or exists(select 1 from public.edthon_members own
      where own.entry_id=r.id and own.user_id=$1 and own.verified_at is not null))
    limit 1`, [userId, eventId]);
  return entry ?? null;
}

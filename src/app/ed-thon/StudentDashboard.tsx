import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CheckCircle2, Clock3, UserRound } from "lucide-react";
import { EdThonProgress, nextEdThonStep } from "@/lib/edthon-dashboard";
import CalendarMenu from "./CalendarMenu";
import styles from "./student-dashboard.module.css";

const format = (value: string | Date | null) => value ? new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
}).format(new Date(value)) + " IST" : "Not announced";

export default function StudentDashboard({ entry, startsAt, endsAt, registrationDeadline, eventId }: {
  entry: EdThonProgress; startsAt: string | Date | null; endsAt: string | Date | null;
  registrationDeadline: string; eventId: string;
}) {
  const next = nextEdThonStep(entry, endsAt);
  const verified = entry.roster.filter(member => member.verified).length;
  return <section className={styles.dashboard} aria-labelledby="my-edthon-heading">
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>MY EDTHON</p><h1 id="my-edthon-heading">{entry.team_name || "Your team"}</h1>
        <p>{entry.lead ? "Team lead" : "Team member"} · {verified}/{entry.roster.length} members verified</p></div>
      {entry.registered_at && !entry.refunded_at && <CalendarMenu eventId={eventId}/>}
    </header>
    <div className={styles.next}>
      <div className={styles.nextBody}><p className={styles.eyebrow}>NEXT STEP</p><h2>{next.title}</h2><p>{next.detail}</p>
        <Link className={styles.primary} href={next.href}>{next.label}<ArrowRight size={18} aria-hidden/></Link>
      </div>
      <Image src="/edthon-team.png" width={1672} height={941} sizes="(max-width:700px) 100vw, (max-width:1100px) 40vw, 420px"
        alt="Students collaborating on a project at a laptop" className={styles.teamImage}/>
    </div>
    <ol className={styles.stages} aria-label="Submission progress">
      {[["Enrolled", !!entry.registered_at], ["Slides uploaded", entry.uploaded], ["Slides approved", entry.deck_review === "approved"], ["Project submitted", entry.submitted]].map(([label, done]) =>
        <li key={String(label)}><span aria-hidden>{done ? <CheckCircle2 size={18}/> : <Clock3 size={18}/>}</span><span>{label}<small>{done ? "Complete" : "Pending"}</small></span></li>)}
    </ol>
    <div className={styles.columns}>
      <section id="team" className={styles.team} aria-labelledby="team-heading">
        <div className={styles.sectionHeading}><h2 id="team-heading">Your team</h2><span>{entry.roster.length}/4 members</span></div>
        <ul>{entry.roster.map(member => <li key={member.id}>
          <span className={styles.avatar} aria-hidden><UserRound size={20}/></span>
          <div><strong>{member.name}{member.self ? " (you)" : ""}</strong><small>{member.lead ? "Team lead" : "Teammate"}</small></div>
          <span className={styles.verification}>{member.verified ? <CheckCircle2 size={16} aria-hidden/> : <Clock3 size={16} aria-hidden/>}{member.verified ? "Verified" : "Invited"}</span>
        </li>)}</ul>
      </section>
      <section className={styles.deadlines} aria-labelledby="deadlines-heading"><h2 id="deadlines-heading">Key dates</h2>
        <dl><div><dt>Registration closes</dt><dd>{registrationDeadline} IST</dd></div>
          <div><dt>Hackathon starts</dt><dd>{format(startsAt)}</dd></div>
          <div><dt>Slides due</dt><dd>{format(entry.slide_deadline ?? endsAt)}</dd></div>
          <div><dt>Project deadline</dt><dd>{format(endsAt)}</dd></div></dl>
        <p>Slides need approval before your lead can submit the project link.</p>
      </section>
    </div>
    {entry.registered_at && !entry.refunded_at && !entry.final_result && !entry.submitted && (() => {
      const needsSlides = !entry.uploaded || entry.deck_review === "revise";
      const due = needsSlides ? entry.slide_deadline ?? endsAt : endsAt;
      const remaining = due ? new Date(due).getTime() - Date.now() : 0;
      return remaining > 0 && remaining <= 86400000 && (needsSlides || entry.deck_review === "approved") &&
        <p className="edthon-notice" role="status">{needsSlides ? "Your presentation" : "Your final project"} is due within 24 hours · {format(due)}.</p>;
    })()}
    {(entry.uploaded || entry.submitted) && <section className="edthon-notice"><h2>Submission receipts</h2>
      {entry.uploaded && <p><strong>{entry.deck_filename || "Presentation"}</strong> · Version {entry.deck_version} · {entry.deck_review || "Pending review"}{entry.deck_received_at && <> · Received {format(entry.deck_received_at)}</>}</p>}
      {entry.submitted && <p><strong>Final project</strong>{!!entry.project_version && <> · Version {entry.project_version}</>}{entry.submitted_at && <> · Received {format(entry.submitted_at)}</>} · {entry.final_result ? "Reviewed" : "Awaiting review"}</p>}
    </section>}
    <details className={styles.preparation}>
      <summary>What should our submission include?</summary>
      <ul>
        <li><strong>Presentation:</strong> your problem ID, who needs the solution, your approach and a short demo plan.</li>
        <li><strong>Project link:</strong> a repository or deployed demo reviewers can open, with clear setup or usage steps.</li>
        <li><strong>Your contribution:</strong> what each teammate built, tested or researched. Record your own work after submitting.</li>
      </ul>
      <p>Keep passwords, API keys and private student data out of slides and repositories.</p>
    </details>
  </section>;
}

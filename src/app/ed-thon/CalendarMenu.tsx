import { CalendarPlus } from "lucide-react";
import styles from "./events.module.css";

export default function CalendarMenu({eventId}:{eventId:string}) {
  const url="/api/edthon/material?kind=calendar&id="+encodeURIComponent(eventId);
  return <details className={styles.calendar}>
    <summary><CalendarPlus size={18} aria-hidden/>Add to calendar</summary>
    <nav aria-label="Choose a calendar">
      <a href={url+"&provider=google"} target="_blank" rel="noopener noreferrer">Google Calendar</a>
      <a href={url+"&provider=outlook"} target="_blank" rel="noopener noreferrer">Outlook.com</a>
      <a href={url+"&provider=office365"} target="_blank" rel="noopener noreferrer">Microsoft 365</a>
      <a href={url} download="edthon.ics">Apple Calendar or another app (.ics)</a>
    </nav>
    <p>Choose your calendar, then confirm the event. For an .ics file, open it in your calendar app and choose Add or Import.</p>
  </details>;
}

function escapeText(value: string) {
  return value.replace(/\\/g,"\\\\").replace(/\r\n?|\n/g,"\\n").replace(/[,;]/g,"\\$&");
}

function fold(line: string) {
  let result = "", size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += char;
    size += bytes;
  }
  return result;
}

type CalendarEvent = {id:string; title:string; venue:string; event_date:string; starts_at?:Date; ends_at?:Date};
export type CalendarProvider = "google" | "outlook" | "office365";
const iso = (date:Date)=>date.toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/, "Z");
const eventUrl = (event:CalendarEvent)=>event.id==="2e42bff1-4563-44de-859b-5ab001232027" ?
  "https://www.edworld.co.in/ed-thon/2027" : "https://www.edworld.co.in/ed-thon";
const nextDay = (date:string)=>new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10);

export function calendarLink(event:CalendarEvent, provider:CalendarProvider) {
  const timed = !!(event.starts_at && event.ends_at);
  const description = "EdThon hackathon. View your team and submission details at "+eventUrl(event);
  if(provider==="google") {
    const url=new URL("https://calendar.google.com/calendar/render");
    url.search=new URLSearchParams({action:"TEMPLATE",text:event.title,location:event.venue,
      details:description,ctz:"Asia/Kolkata",dates:timed ? iso(event.starts_at!)+"/"+iso(event.ends_at!) :
        event.event_date.replaceAll("-","")+"/"+nextDay(event.event_date).replaceAll("-","")}).toString();
    return url.href;
  }
  const url=new URL(provider==="office365" ? "https://outlook.office.com/calendar/0/deeplink/compose" :
    "https://outlook.live.com/calendar/0/deeplink/compose");
  url.search=new URLSearchParams({path:"/calendar/action/compose",rru:"addevent",subject:event.title,
    location:event.venue,body:description,startdt:timed ? event.starts_at!.toISOString() : event.event_date,
    enddt:timed ? event.ends_at!.toISOString() : nextDay(event.event_date),allday:String(!timed)}).toString();
  return url.href;
}

export function calendar(event: CalendarEvent) {
  const stamp = iso(new Date());
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//EdWorld Co//EdThon//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "BEGIN:VEVENT","UID:"+event.id+"@edworld.co.in","DTSTAMP:"+stamp,
    ...(event.starts_at && event.ends_at ? ["DTSTART:"+iso(event.starts_at),"DTEND:"+iso(event.ends_at)] : ["DTSTART;VALUE=DATE:"+event.event_date.replaceAll("-",""),"DTEND;VALUE=DATE:"+nextDay(event.event_date).replaceAll("-","")]),
    "SUMMARY:"+escapeText(event.title),"LOCATION:"+escapeText(event.venue),
    "DESCRIPTION:"+escapeText("View your team and submissions at "+eventUrl(event)),
    "URL:"+eventUrl(event),"END:VEVENT","END:VCALENDAR",""
  ].map(fold).join("\r\n");
}

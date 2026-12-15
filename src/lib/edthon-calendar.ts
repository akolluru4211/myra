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

export function calendar(event: {id:string; title:string; venue:string; event_date:string; starts_at?:Date; ends_at?:Date}) {
  const iso = (date:Date)=>date.toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/, "Z");
  const stamp = iso(new Date());
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//EdWorld Co//EdThon//EN",
    "BEGIN:VEVENT","UID:"+event.id+"@edworld.co.in","DTSTAMP:"+stamp,
    ...(event.starts_at && event.ends_at ? ["DTSTART:"+iso(event.starts_at),"DTEND:"+iso(event.ends_at)] : ["DTSTART;VALUE=DATE:"+event.event_date.replaceAll("-","")]),
    "SUMMARY:"+escapeText(event.title),"LOCATION:"+escapeText(event.venue),
    "URL:https://www.edworld.co.in/ed-thon","END:VEVENT","END:VCALENDAR",""
  ].map(fold).join("\r\n");
}

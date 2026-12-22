export function projectLink(input: string) {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.href.length > 2048) return null;
    if (url.hostname === "github.com" && /^\/[\w-]+\/[\w.-]+\/?$/.test(url.pathname)) return url.href;
    if (/^[a-z0-9][a-z0-9-]*\.vercel\.app$/.test(url.hostname)) return url.href;
  } catch {}
  return null;
}

export function teammates(names: string[], size: number) {
  const roster = names.map(name=>name.trim());
  return roster.length === size-1 && roster.every(name=>name && name.length<=80) &&
    new Set(roster.map(name=>name.toLowerCase())).size===roster.length ? roster : null;
}

export function deckType(name: string, bytes: Buffer) {
  if (bytes.length > 4194304 || bytes.length < 512) return null;
  if (/\.pdf$/i.test(name) && bytes.subarray(0,5).toString()==="%PDF-" &&
      bytes.subarray(-1024).toString("latin1").trimEnd().endsWith("%%EOF") &&
      !/\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction(?!\s*\[\s*\d+\s+\d+\s+R\s+\/FitH\s+null\s*\]))\b/i.test(bytes.toString("latin1"))) return "pdf";
  if (/\.pptx$/i.test(name) && bytes.readUInt32LE(0)===0x04034b50 &&
      bytes.includes("ppt/presentation.xml") && bytes.includes("[Content_Types].xml") &&
      !bytes.includes("vbaProject.bin")) return "pptx";
  if (/\.ppt$/i.test(name) && bytes.subarray(0,8).toString("hex")==="d0cf11e0a1b11ae1" &&
      bytes.includes(Buffer.from("PowerPoint Document","utf16le"))) return "ppt";
  return null;
}

export function teamEmails(input:string[],lead:string) {
  const emails=input.map(v=>v.trim().toLowerCase());
  return emails.length<=3 && new Set([...emails,lead.toLowerCase()]).size===emails.length+1 &&
    emails.every(v=>v.length<=254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v)) ? emails : null;
}

export function projectContributions(ids: string[], roles: string[], remarks: string[], roster: string[]) {
  if (roster.length <= 1) return ids.length || roles.length || remarks.length ? null : [];
  if (ids.length !== roster.length || roles.length !== ids.length || remarks.length !== ids.length ||
      new Set(ids).size !== ids.length || ids.some(id => !roster.includes(id))) return null;
  const notes = ids.map((memberId, i) => ({memberId, role: roles[i].trim(), remarks: remarks[i].trim()}));
  return notes.some(n => n.role.length > 100 || n.remarks.length > 1000) ? null : notes;
}

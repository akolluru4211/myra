type Row = Record<string, unknown>;

function csv(value: unknown) {
  const raw = String(value ?? "");
  const safe = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function xml(value: unknown) {
  return Array.from(String(value ?? "")).filter(c => {
    const n = c.codePointAt(0)!;
    return [9,10,13].includes(n) || (n>=32 && n<=55295) || (n>=57344 && n<=65533) || n>=65536;
  }).join("").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

export function download(format:string, name:string, columns:string[], rows:Row[]) {
  const isCsv = format==="csv";
  const body = isCsv
    ? "\uFEFF"+[columns.join(","), ...rows.map(row=>columns.map(key=>csv(row[key])).join(","))].join("\r\n")
    : '<?xml version="1.0" encoding="UTF-8"?>\n<records>'+rows.map(row=>
      "<record>"+columns.map(key=>"<"+key+">"+xml(row[key])+"</"+key+">").join("")+"</record>"
    ).join("\n")+"</records>";
  return new Response(body,{headers:{
    "Content-Type":(isCsv?"text/csv":"application/xml")+"; charset=utf-8",
    "Content-Disposition":'attachment; filename="'+name+(isCsv?'.csv"':'.xml"'),
    "Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff"
  }});
}

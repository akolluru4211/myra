"use client";

export default function Materials({field, terms="", deadline="", hasPdf=false, locked=false}: {
  field:string; terms?:string; deadline?:string; hasPdf?:boolean; locked?:boolean;
}) {
  return <>
    <label className="block text-sm">Registration deadline (IST)
      <input type="datetime-local" name="deadline" defaultValue={deadline} disabled={locked} className={field}/>
      <small>{locked ? "Locked after checkout starts." : "Leave blank to close at the end of the event day. New paid checkouts stop 16 minutes earlier."}</small>
    </label>
    <label className="block text-sm">Terms and conditions
      <textarea name="terms" defaultValue={terms} rows={4} maxLength={10000} className={field}/>
    </label>
    <label className="block text-sm">{hasPdf ? "Replace problem statement" : "Problem statement"} (PDF, up to 768 KB)
      <input type="file" accept=".pdf,application/pdf" name="brief" className={field}
        onChange={({currentTarget: input})=>input.setCustomValidity((input.files?.[0]?.size ?? 0)>786432 ? "Choose a PDF up to 768 KB." : "")}/>
    </label>
    {hasPdf && <label className="block"><input type="checkbox" name="remove"/> Remove current PDF</label>}
  </>;
}

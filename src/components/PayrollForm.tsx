"use client";
import {useState} from "react";
import type {TeamMember} from "@/lib/types";
import {staffRequest} from "@/lib/staff-client";

export function PayrollForm({team,reload}:{team:TeamMember[],reload:()=>Promise<void>}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 return <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 py-5" onSubmit={async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const data=Object.fromEntries(new FormData(form));
  if(!confirm("Publish this payslip for "+data.period+"? The employee will see it immediately."))return;
  setBusy(true);setError("");
  try{await staffRequest("payroll",data); form.reset();await reload()}
  catch(err){setError(err instanceof Error?err.message:"Unable to publish")}
  finally{setBusy(false)}
 }}>
 <label>Employee<select name="employee" required className="w-full p-2 border rounded-lg bg-black"><option value="">Choose employee</option>{team.map(m=><option key={m.id} value={m.id}>{m.name} · {m.workEmail}</option>)}</select></label>
 <label>Pay month<input name="period" type="month" required className="w-full p-2 border rounded-lg bg-black"/></label>
 {["base","allowances","deductions"].map(k=><label key={k} className="capitalize">{k} (₹)<input type="number" name={k} min={k==="base"?0.01:0} step="0.01" defaultValue={k==="base"?"":0} required className="w-full p-2 border rounded-lg bg-black"/></label>)}
 <button disabled={busy} className="bg-amber-300 text-black p-2 rounded-lg self-end">Publish payslip</button>
 <p className="col-span-full">Payments are handled separately. Mark paid only after confirming the transfer.</p>
 {error&&<p role="alert" className="col-span-full">{error}</p>}
 </form>
}

"use client";
import {useCallback,useEffect,useState} from "react";
type Row=Record<string,any>;
async function api(body?:Row){
 const r=await fetch("/api/freelance/guidance",{method:body?"POST":"GET",cache:"no-store",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw new Error(d.error||"Request failed.");return d;
}
function useGuidance(){
 const [data,setData]=useState<Row|null>(null),[error,setError]=useState(""),[message,setMessage]=useState("");
 const load=useCallback(async()=>{try{setData(await api());}catch(e){setError((e as Error).message);}},[]);
 useEffect(()=>{void load();},[load]);
 async function save(body:Row){try{setError("");await api(body);setMessage("Saved.");await load();return true;}catch(e){setError((e as Error).message);return false;}}
 return {data,error,message,save};
}
const keys=["title","description","deliverables","category","budget","deadline","revisions"];
export function RequestGuide({categories,submit,fee,busy}:{categories:Row[];submit:(f:FormData)=>Promise<void>;fee:number;busy:boolean}){
 const {data,error,message,save}=useGuidance();
 const [values,setValues]=useState<Record<string,string>>({});
 const [rehire,setRehire]=useState("");
 useEffect(()=>{if(data?.draft)setValues(data.draft);},[data?.draft]);
 function set(k:string,v:string){setValues(old=>({...old,[k]:v}));}
 function usePackage(p:Row){setRehire("");setValues({title:p.title,description:p.inclusions+"\nExclusions: "+p.exclusions+"\nPrerequisites: "+p.prerequisites,deliverables:p.inclusions,category:p.category_id,budget:String(Number(p.price_paise)/100),deadline:"",revisions:String(p.revisions)});}
 function repeat(p:Row){setRehire(p.id);setValues({title:p.title,description:p.description,deliverables:p.deliverables,category:p.category_id,budget:String(Number(p.budget_paise)/100),deadline:"",revisions:String(p.revision_limit)});}
 return <section className="fr-panel">
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {!!data?.packages.length&&<label>Optional fixed-scope package<select defaultValue="" onChange={e=>{const p=data.packages.find((p:Row)=>p.id===e.target.value);if(p)usePackage(p);}}><option value="">Choose a package</option>{data.packages.map((p:Row)=><option key={p.id} value={p.id}>{p.title} · ₹{Number(p.price_paise)/100} · {p.delivery_days} days · {p.revisions} revisions</option>)}</select></label>}
  {!!data?.previous.length&&<label>Reuse a completed request<select defaultValue="" onChange={e=>{const p=data.previous.find((p:Row)=>p.id===e.target.value);if(p)repeat(p);}}><option value="">Choose a previous project</option>{data.previous.map((p:Row)=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
  {data?.packages.map((p:Row)=><details key={p.id}><summary>{p.title} · Package details</summary><p>Includes: {p.inclusions}</p><p>Excludes: {p.exclusions}</p><p>Prerequisites: {p.prerequisites}</p></details>)}
  <form className="fr-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(rehire)f.set("rehireProjectId",rehire);await submit(f);}}>
   {rehire&&<p>Rehire requested subject to availability, acceptance and admin assignment. <button type="button" className="fr-outline" onClick={()=>setRehire("")}>Clear rehire</button></p>}
   {["title","description","deliverables","category","budget","deadline","revisions"].map(k=><label key={k}>{({title:"Project title",description:"Desired outcome and required materials",deliverables:"Expected deliverables",category:"Category",budget:"Budget (INR)",deadline:"Deadline",revisions:"Revision limit"} as Row)[k]}
    {k==="category"?<select name={k} value={values[k]||""} onChange={e=>set(k,e.target.value)} required><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>:
    ["description","deliverables"].includes(k)?<textarea name={k} value={values[k]||""} onChange={e=>set(k,e.target.value)} required maxLength={k==="description"?6000:4000}/>:
    <input name={k} type={k==="budget"||k==="revisions"?"number":k==="deadline"?"date":"text"} min={k==="revisions"?0:k==="budget"?1:undefined} max={k==="revisions"?10:undefined} step={k==="budget"?"0.01":undefined} value={values[k]??(k==="revisions"?"2":"")} onChange={e=>set(k,e.target.value)} required/>}</label>)}
   <label>Brief attachment (PDF, PNG, JPEG)<input type="file" name="attachment" accept="application/pdf,image/png,image/jpeg"/></label>
   <div className="fr-panel" aria-live="polite"><h3>Price estimate</h3><p>Project price: ₹{Math.max(0,Number(values.budget)||0).toFixed(2)}</p><p>Platform fee ({(fee/100).toFixed(2)}%): ₹{(Math.round(Math.max(0,Number(values.budget)||0)*100*fee/10000)/100).toFixed(2)}</p><strong>Total: ₹{((Math.round(Math.max(0,Number(values.budget)||0)*100)+Math.round(Math.max(0,Number(values.budget)||0)*100*fee/10000))/100).toFixed(2)}</strong><p>No payment now. Pay only after review and assignment. Your confirmed project shows the final total before checkout.</p></div>
   <button type="button" className="fr-outline" onClick={()=>void save({action:"draft",content:Object.fromEntries(keys.map(k=>[k,values[k]??(k==="revisions"?"2":"")]))})}>Save draft</button>
   <button className="fr-primary" disabled={busy}>Submit request</button>
  </form>
 </section>;
}
export function ProjectGuidance({project,user}:{project:Row;user:string}){
 const {data,error,message,save}=useGuidance();
 const [allowed,setAllowed]=useState(!!project.portfolio_consent);
 useEffect(()=>setAllowed(!!project.portfolio_consent),[project.id,project.portfolio_consent]);
 if(!['assigned','in progress','revision requested','completed'].includes(project.status)&&!data?.changes.some((c:Row)=>c.project_id===project.id))return null;
 return <section className="fr-panel"><h3>Scope and publication</h3>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 {project.status==="completed"&&project.client_id===user&&<label><input type="checkbox" checked={allowed} onChange={e=>{const checked=e.target.checked;void save({action:"portfolio_consent",projectId:project.id,allow:checked}).then(ok=>{if(ok)setAllowed(checked);});}}/> Allow freelancer to publish this project in a portfolio</label>}
 {data?.changes.filter((c:Row)=>c.project_id===project.id).map((c:Row)=><article key={c.id}><p>{c.body} · {c.status}</p>{c.status==="pending"&&c.proposed_by!==user&&["accepted","declined"].map(status=><button className="fr-outline" key={status} onClick={()=>void save({action:"decide_scope",projectId:project.id,id:c.id,status})}>{status}</button>)}</article>)}
 {["assigned","in progress","revision requested"].includes(project.status)&&<form className="fr-form" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await save({action:"propose_scope",projectId:project.id,body:new FormData(f).get("body")}))f.reset();}}>
 <label>Propose a scope change<textarea name="body" required minLength={20} maxLength={4000}/></label><p>Price changes require a new payment agreement through support.</p><button className="fr-outline">Request approval</button></form>}
 </section>;
}
export function PackageAdmin({categories}:{categories:Row[]}){
 const {data,error,message,save}=useGuidance();
 const [editing,setEditing]=useState<Row|null>(null);
 return <section className="fr-panel"><h2>Publish a fixed-scope package</h2>{error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 {!!data?.packages.length&&<div>{data.packages.map((p:Row)=><p key={p.id}>{p.title} · {p.active?"Published":"Draft"} <button className="fr-outline" onClick={()=>setEditing(p)}>Edit</button></p>)}</div>}
 {editing&&<button className="fr-outline" onClick={()=>setEditing(null)}>Cancel editing</button>}
 <form key={editing?.id||"new"} className="fr-form" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);if(await save({action:"package",id:editing?.id,title:d.get("title"),category:d.get("category"),inclusions:d.get("inclusions"),exclusions:d.get("exclusions"),prerequisites:d.get("prerequisites"),price:Math.round(Number(d.get("price"))*100),days:Number(d.get("days")),revisions:Number(d.get("revisions")),active:d.has("active")})){f.reset();setEditing(null);}}}>
 {["title","inclusions","exclusions","prerequisites"].map(k=><label key={k}>{k}<input name={k} defaultValue={editing?.[k]||""} required maxLength={k==="title"?120:2000}/></label>)}
 <label>Category<select name="category" defaultValue={editing?.category_id}>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
 <label>Price INR<input name="price" defaultValue={editing?Number(editing.price_paise)/100:undefined} type="number" min="1" step=".01" required/></label><label>Delivery days<input name="days" defaultValue={editing?.delivery_days} type="number" min="1" max="365" required/></label>
 <label>Revisions<input name="revisions" defaultValue={editing?.revisions} type="number" min="0" max="10" required/></label><label><input name="active" defaultChecked={!!editing?.active} type="checkbox"/> Publish</label><button className="fr-primary">Save package</button>
 </form></section>;
}

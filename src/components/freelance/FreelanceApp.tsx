"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {RequestGuide,ProjectGuidance,PackageAdmin} from "./ProjectGuidance";
import { ArrowRight, ArrowLeft, BriefcaseBusiness, PenTool, Video, Code2, FileText, ShieldCheck, Users, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Row=Record<string,any>;
type Data={paymentMode:string;paymentConfigured:boolean;user:Row;profile:Row|null;categories:Row[];feeBps:number;projects:Row[];events:Row[];files:Row[];applications:Row[];reviews:Row[];support:Row[];profiles:Row[];orders:Row[];policies:Row[]};
type Tab="home"|"work"|"requests"|"profile"|"admin"|"support"|"policies";
const categories=[["Graphic design",PenTool],["Video editing",Video],["Website development",Code2],["Content writing",FileText]] as const;
const money=(paise:number|string)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(paise)/100);
const value=(f:FormData,k:string)=>String(f.get(k)||"");
function Field({label,name,type="text",required=true,defaultValue="",placeholder="",maxLength=1000}:{label:string;name:string;type?:string;required?:boolean;defaultValue?:string;placeholder?:string;maxLength?:number}) {
  return <label>{label}{type==="textarea" ? <textarea name={name} defaultValue={defaultValue} placeholder={placeholder} maxLength={maxLength} required={required}/> :
    <input name={name} type={type} step={type==="number" ? "0.01" : undefined} min={type==="number" ? "1" : undefined} defaultValue={defaultValue} placeholder={placeholder} maxLength={maxLength} required={required}/>}</label>;
}
export default function FreelanceApp({adminOnly=false}:{adminOnly?:boolean}){
  const [tab,setTab]=useState<Tab>(adminOnly?"admin":"home"), [data,setData]=useState<Data|null>(null);
  const initialView=useRef(false);
  const pending=useRef(false),lastRequest=useRef<{key:string;signature:string}|null>(null);
  const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
  const [draftFeedback,setDraftFeedback]=useState<Record<string,string[]>>({});
  const [backUrl,setBackUrl]=useState("/dashboard");
  const [search,setSearch]=useState("");
  const [selected,setSelected]=useState(""),[policy,setPolicy]=useState("privacy"),[policies,setPolicies]=useState<Row[]>([]);
  const refresh=useCallback(async()=>{
    setLoading(true);
    try {
      const r=await fetch("/api/freelance",{cache:"no-store"});
      if(r.status===401){setData(null);return;}
      const d=await r.json();
      if(!r.ok) throw new Error(d.error||"Could not load workspace.");
      setData(d);
      if(!initialView.current){initialView.current=true;setTab(adminOnly?'admin':d.profile?'work':'profile');}
    } catch(e){setError(e instanceof Error?e.message:"Could not load workspace.");}
    finally{setLoading(false);}
  },[adminOnly]);
  useEffect(()=>{

    if (window.location.hostname === "freelance.edworld.co.in") setBackUrl("https://www.edworld.co.in");
    void refresh();
    void fetch("/api/freelance/policies").then(r=>r.ok?r.json():null).then(d=>{if(d)setPolicies(d.policies)}).catch(()=>{});},[refresh]);
  function go(t:Tab,id=""){setTab(t);setSelected(id);setError("");setNotice("");window.scrollTo({top:0,behavior:"smooth"});}
  async function action(payload:Row) {
    const r=await fetch("/api/freelance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const d=await r.json(); if(!r.ok)throw new Error(d.error||"Request failed."); return d;
  }
  async function run(fn:()=>Promise<void>){
    if(pending.current)return;
    pending.current=true;
    setBusy(true);setError("");setNotice("");
    try{await fn();await refresh();setNotice("Changes saved.");}catch(e){setError(e instanceof Error?e.message:"Request failed.");}finally{setBusy(false);pending.current=false;}
  }
  async function upload(id:string,file:File){
    const f=new FormData();f.set("projectId",id);f.set("file",file);
    const r=await fetch("/api/freelance/files",{method:"POST",body:f});const d=await r.json();
    if(!r.ok)throw new Error(d.error||"Upload failed.");
  }
  function requireAccount(t:Tab){if(!data){window.location.assign("/login?next=%2Fworkspace%3Fmode%3Dfreelancer");return;} if(!data.profile && ["work","requests"].includes(t)){go("profile");setNotice("Complete your profile to continue.");return;} go(t);}
  async function createProject(f:FormData){
    const signature=JSON.stringify(Array.from(f.entries()).map(([k,v])=>[k,typeof v==='string'?v:[v.name,v.size,v.lastModified]]));
    if(lastRequest.current?.signature!==signature)lastRequest.current={signature,key:crypto.randomUUID()};
    const result=await action({action:"create",requestKey:lastRequest.current!.key,title:value(f,"title"),description:value(f,"description"),category:value(f,"category"),
      rehireProjectId:value(f,"rehireProjectId")||null,deliverables:value(f,"deliverables"),budget:Math.round(Number(value(f,"budget"))*100),deadline:value(f,"deadline"),revisions:Number(value(f,"revisions"))});
    const file=f.get("attachment"); if(file instanceof File && file.size){
      try {await upload(result.id,file);}catch(e){await refresh();setSelected(result.id);throw new Error("Request saved, but attachment failed. Open the request to retry.");}
    }
    setSelected(result.id);
    lastRequest.current=null;
  }
  async function pay(id:string){
    const r=await fetch("/api/freelance/payment",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"order",projectId:id})});
    const order=await r.json();if(!r.ok)throw new Error(order.error||"Payment unavailable.");
    const w=window as any;
    if(!w.Razorpay) await new Promise<void>((resolve,reject)=>{
      const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";
      script.onload=()=>resolve();script.onerror=()=>reject(new Error("Checkout could not load."));document.head.appendChild(script);
    });
    await new Promise<void>((resolve,reject)=>{
      const checkout=new w.Razorpay({key:order.key,order_id:order.orderId,amount:order.amount,currency:"INR",name:"EdWorld EdGig",
        description:order.mode==="test"?"TEST payment":"Project payment",modal:{ondismiss:()=>reject(new Error("Checkout closed. No payment was confirmed."))},
        handler:async(response:Row)=>{
          try{
            const v=await fetch("/api/freelance/payment",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
              action:"verify",projectId:id,orderId:response.razorpay_order_id,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature})});
            const d=await v.json();if(!v.ok)throw new Error(d.error||"Payment verification pending.");resolve();
          }catch(e){reject(e);}
        }});
      checkout.on("payment.failed",()=>reject(new Error("Payment failed. Please try again.")));checkout.open();
    });
  }
  const project=data?.projects.find(p=>p.id===selected);
  const listings=data?.projects.filter(p=>p.approved_listing && p.status==='under review' && !p.workspace && (p.title+' '+p.description+' '+p.category).toLowerCase().includes(search.trim().toLowerCase()))||[];
  const mine=(p:Row)=>p.client_id===data?.user.id || p.freelancer_id===data?.user.id || p.mentor_id===data?.user.id;
  const act=(actionName:string,id:string,extra:Row={})=>run(async()=>{await action({action:actionName,projectId:id,...extra});});
  function submitForm(e:React.FormEvent<HTMLFormElement>,fn:(f:FormData)=>Promise<void>){
    e.preventDefault();const f=new FormData(e.currentTarget);void run(()=>fn(f));
  }
  const nav: [Tab,string][]=[["home","Home"],["work","Find gig work"],["requests","Post a requirement"],["profile","Profile"],["support","Support"]];
  return <div className="fr-site">
    <header className="fr-header"><div className="fr-header-inner">
      <button className="fr-brand" onClick={()=>adminOnly ? window.location.assign("/admin") : go("home")}><Image src="/images/edworld-mark.png" alt="" width={36} height={36}/> <span>EdWorld <b>EdGig</b></span></button>
      {!adminOnly && <nav aria-label="Freelance navigation">{nav.map(([key,label])=><button key={key} aria-current={tab===key?"page":undefined} onClick={()=>key==="home"?go(key):requireAccount(key)}>{label}</button>)}</nav>}
      {data?<button className="fr-outline" onClick={()=>void run(async()=>{await createClient().auth.signOut(); await fetch("/api/auth/logout",{method:"POST"}); if(adminOnly){window.location.assign("/auth/admin-login");return;} setData(null);go("home");})}><LogOut size={16}/> Sign out</button>
        :<Link className="fr-outline" href={adminOnly ? "/auth/admin-login?redirectUrl=%2Fadmin%2Ffreelance" : "/login?redirectUrl=%2Ffreelance"}>Sign in</Link>}
    </div></header>
    <main className="fr-main">
      {error && <div className="fr-alert" role="alert">{error} <button onClick={()=>setError("")}>Dismiss</button></div>}
      {notice && <div className="fr-notice" role="status">{notice}</div>}
      {loading && <p className="fr-muted" role="status">Loading workspace…</p>}
      {tab==="home" && <>
        <section className="fr-hero"><div><p className="fr-eyebrow">EDWORLD FREELANCE</p>
          <h1>Turn your skills into paid opportunities.</h1>
          <p>Hire talented students and professionals, or find your first paid project with EdWorld.</p>
          <div className="fr-actions"><button className="fr-primary" onClick={()=>requireAccount("requests")}>Hire Talent <ArrowRight size={18}/></button>
            <button className="fr-outline" onClick={()=>requireAccount("work")}>Find Work <ArrowRight size={18}/></button></div>
        </div><div className="fr-hero-art" aria-hidden="true"><BriefcaseBusiness size={88} strokeWidth={1.2}/></div></section>
        <section><h2>Explore services</h2><div className="fr-grid">{categories.map(([label,Icon])=><button className="fr-category" key={label} onClick={()=>requireAccount("work")}><Icon size={24}/><span>{label}</span><ArrowRight size={16}/></button>)}</div></section>
        <section className="fr-how"><div><h2>For clients</h2><ol><li>Describe your project and budget.</li><li>Edworld reviews the request and applicants.</li><li>Track delivery and approve completed work.</li></ol></div>
          <div><h2>For freelancers</h2><ol><li>Complete your profile and confirm you are 18 or older.</li><li>Apply to approved project listings.</li><li>Work in your project space and submit for review.</li></ol></div></section>
        <section className="fr-mentor"><ShieldCheck size={28}/><div><h2>Mentor-supported review</h2><p>Admins can assign an approved mentor to give professional feedback on scope and delivery. Mentors support learning and original work.</p></div></section>
      </>}
      {tab==="profile" && data && <section><h1>Your profile</h1><p>One account can hire, freelance and apply to mentor. Freelancers must be 18 or older.</p>
        <form className="fr-form fr-panel" onSubmit={e=>submitForm(e,async f=>{await action({action:"profile",name:value(f,"name"),intro:value(f,"intro"),skills:value(f,"skills").split(",").map(s=>s.trim()).filter(Boolean),portfolio:value(f,"portfolio"),availability:value(f,"availability"),business:value(f,"business"),adult:f.get("adult")==="on",conduct:f.get("conduct")==="on"});})}>
          <Field label="Display name" name="name" defaultValue={data.profile?.display_name||""} maxLength={100}/>
          <Field label="Introduction" name="intro" type="textarea" required={false} defaultValue={data.profile?.intro||""}/>
          <Field label="Skills, separated by commas" name="skills" required={false} defaultValue={data.profile?.skills?.join(", ")||""}/>
          <Field label="Portfolio URL (HTTPS)" name="portfolio" type="url" required={false} defaultValue={data.profile?.portfolio_url||""}/>
          <label>Availability<select name="availability" defaultValue={data.profile?.availability||"unavailable"}><option value="unavailable">Unavailable</option><option value="limited">Limited</option><option value="available">Available</option></select></label>
          <Field label="Business name (optional)" name="business" required={false} defaultValue={data.profile?.business_name||""}/>
          <label className="fr-check"><input type="checkbox" name="adult" disabled={data.user.minor} defaultChecked={!!data.profile?.adult_attested_at&&!data.user.minor}/> I confirm I am at least 18 years old to apply for freelance work.</label>
          <label className="fr-check"><input type="checkbox" name="conduct" defaultChecked={!!data.profile?.conduct_accepted_at}/> I accept the <Link href="/freelance/policies/acceptable-use">project and conduct terms</Link>.</label><button className="fr-primary" disabled={busy}>Save profile</button>
        </form>
        <form className="fr-form fr-panel" onSubmit={e=>submitForm(e,async f=>{await action({action:"mentor_apply",experience:value(f,"experience")});})}>
          <h2>Apply as a mentor</h2><p>Status: {data.profile?.mentor_status||"none"}</p>
          <Field label="Experience and expertise" name="experience" type="textarea" maxLength={3000}/>
          <button className="fr-outline" disabled={busy||data.user.minor||!data.profile?.adult_attested_at||!data.profile?.conduct_accepted_at||["pending","approved"].includes(data.profile?.mentor_status)}>Submit application</button>
        </form>
      </section>}
      {tab==="requests" && data && !project && <section><h1>Post an EdGig requirement</h1><p>Submit a request for manual review and matching. Tutoring and feedback are welcome; completing graded assignments or exams for someone else is prohibited.</p>
        <RequestGuide categories={data.categories} fee={data.feeBps} busy={busy} submit={async f=>{await run(async()=>{await createProject(f);});}}/><h2>Your requests</h2>
        {data.projects.filter(p=>p.client_id===data.user.id).length===0 && <p className="fr-muted">No requests yet.</p>}
        {data.projects.filter(p=>p.client_id===data.user.id).map(p=><button key={p.id} className="fr-project" onClick={()=>go("requests",p.id)}>{p.title} <span>{p.status}</span></button>)}
      </section>}
      {tab==="work" && data && !project && <section><h1>EdGig · Find gig work</h1><label className="fr-search">Search requirements<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by skill, title or category"/></label><p>Apply to approved listings. Edworld admins select and assign freelancers.</p>
        {(!data.profile?.adult_attested_at||!data.profile?.conduct_accepted_at)&&<p>Confirm you are 18 or older and set your availability in <button className="fr-back" onClick={()=>go("profile")}>your profile</button> before applying.</p>}
        {!listings.length && <p className="fr-muted">{search.trim()?'No requirements match your search. Try a different skill or clear the search.':'No approved listings are available yet.'}</p>}
        {listings.map(p=><article key={p.id} className="fr-panel">
          <p className="fr-eyebrow">{p.category}</p><h2>{p.title}</h2><p>{p.description}</p><p>{money(p.budget_paise)} · Due {String(p.deadline).slice(0,10)}</p>
          {p.applied?<p className="fr-muted">Application submitted</p>:<form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"apply",projectId:p.id,message:value(f,"message")});})}>
            <Field label="Why are you a good fit?" name="message" type="textarea" maxLength={2000}/>
            {true?<button type="button" className="fr-outline" disabled={busy} onClick={e=>{
              const form=e.currentTarget.form;if(!form)return;const message=value(new FormData(form),"message");
              void run(async()=>{const result=await action({action:"application_feedback",projectId:p.id,message});setDraftFeedback(old=>({...old,[p.id]:result.checks}));});
            }}>Check draft</button>:<Link className="fr-link" href="/career/evidence">Application preparation checklist</Link>}
            {draftFeedback[p.id]&&<div role="status"><p>Draft checklist</p><ul>{draftFeedback[p.id].map(c=><li key={c}>{c}</li>)}</ul></div>}
            <button className="fr-primary" disabled={busy||data.user.minor||!data.profile?.adult_attested_at||!data.profile?.conduct_accepted_at||data.profile?.availability==='unavailable'}>Apply</button></form>}
        </article>)}
        <h2>Your assignments</h2>{data.projects.filter(p=>p.freelancer_id===data.user.id || p.mentor_id===data.user.id).map(p=><button className="fr-project" key={p.id} onClick={()=>go("work",p.id)}>{p.title}<span>{p.status}</span></button>)}
      </section>}
      {tab==="admin" && data?.user.admin && !project && <section><h1>Freelance administration</h1>
        <PackageAdmin categories={data.categories}/>
        <h2>Project queue</h2>{data.projects.map(p=><button className="fr-project" key={p.id} onClick={()=>go("admin",p.id)}>{p.title}<span>{p.status}</span></button>)}
        <h2>Mentor applications</h2>{data.profiles.filter(p=>p.mentor_status==="pending").map(p=><article className="fr-panel" key={p.user_id}>
          <h3>{p.display_name}</h3><p>{p.mentor_experience}</p><div className="fr-actions">{["approved","declined"].map(status=><button key={status} className="fr-outline" disabled={busy} onClick={()=>void run(async()=>{await action({action:"mentor_review",userId:p.user_id,status});})}>{status}</button>)}</div></article>)}
        <form className="fr-form fr-panel" onSubmit={e=>submitForm(e,async f=>{await action({action:"settings",feeBps:Math.round(Number(value(f,"fee"))*100)});})}>
          <h2>Platform fee</h2><label>Percent<input name="fee" type="number" min="0" max="100" step=".01" defaultValue={data.feeBps/100} required/></label><button className="fr-primary" disabled={busy}>Save fee</button></form>
        <form className="fr-form fr-panel" onSubmit={e=>submitForm(e,async f=>{await action({action:"category",id:value(f,"id"),label:value(f,"label"),active:f.get("active")==="on"});})}>
          <h2>Service categories</h2><Field label="Category ID" name="id" maxLength={40}/><Field label="Label" name="label" maxLength={80}/><label className="fr-check"><input type="checkbox" name="active" defaultChecked/> Active</label><button className="fr-outline" disabled={busy}>Save category</button></form>
        <h2>Users</h2>{data.profiles.map(p=><p key={p.user_id}>{p.display_name} · {p.availability} · Mentor: {p.mentor_status}</p>)}
        <h2>Support and disputes</h2>{data.support.map(s=><article className="fr-panel" key={s.id}><b>{s.kind} · {s.status}</b><p>{s.body}</p>
          <button className="fr-outline" disabled={busy} onClick={()=>void run(async()=>{await action({action:"support_status",id:s.id,status:"resolved"});})}>Mark resolved</button></article>)}
      </section>}
      {project && ["work","requests","admin"].includes(tab) && <section className="fr-workspace">
        <button className="fr-back" onClick={()=>setSelected("")}><ArrowLeft size={16}/> Back to list</button>
        <h1>{project.title}</h1><p>{project.description}</p>{project.status==='submitted'&&<p role="status">Your request is waiting for EdWorld review. Add any supporting files below.</p>}
        <ProjectGuidance project={project} user={data!.user.id}/>{project.deliverables&&<p>Deliverables · {project.deliverables}</p>}{project.mentor_scope&&<p>Mentor scope · {project.mentor_scope}</p>}
        <dl className="fr-details"><div><dt>Status</dt><dd>{project.status}</dd></div><div><dt>Budget</dt><dd>{money(project.budget_paise)}</dd></div>
          <div><dt>Deadline</dt><dd>{String(project.deadline).slice(0,10)}</dd></div><div><dt>Revisions</dt><dd>{project.revisions_used}/{project.revision_limit}</dd></div>
          {project.workspace && <>
          {["assigned","in progress","delivered","revision requested"].includes(project.status) && [project.client_id,project.freelancer_id].includes(data?.user.id) && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"dispute",projectId:project.id,body:value(f,"body")});})}><Field label="Dispute reason" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Report dispute</button></form>}
          {project.status==="disputed" && data?.user.admin && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"resolve_dispute",projectId:project.id,body:value(f,"body")});})}><Field label="Resolution" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Resume previous status</button></form>}<div><dt>Client</dt><dd>{project.client_name||"Client"}</dd></div><div><dt>Freelancer</dt><dd>{project.freelancer_name||"Unassigned"}</dd></div>
            <div><dt>Client payment</dt><dd>{project.client_payment}</dd></div><div><dt>Payout</dt><dd>{project.payout_status}</dd></div></>}
        </dl>
        {project.workspace && <>
          {["assigned","in progress","delivered","revision requested"].includes(project.status) && [project.client_id,project.freelancer_id].includes(data?.user.id) && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"dispute",projectId:project.id,body:value(f,"body")});})}><Field label="Dispute reason" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Report dispute</button></form>}
          {project.status==="disputed" && data?.user.admin && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"resolve_dispute",projectId:project.id,body:value(f,"body")});})}><Field label="Resolution" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Resume previous status</button></form>}
          {data?.user.admin && ["submitted","under review"].includes(project.status) && <div className="fr-actions">
            {project.status==="submitted" && <button className="fr-outline" disabled={busy} onClick={()=>void act("review",project.id)}>Mark under review</button>}
            {!project.approved_listing && <button className="fr-outline" disabled={busy} onClick={()=>{const reason=window.prompt("Reason for rejecting this request");if(reason)void act("reject",project.id,{body:reason});}}>Reject request</button>}{!project.approved_listing && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"approve",projectId:project.id,summary:value(f,"summary")});})}>
              <Field label="Public listing summary (exclude private information)" name="summary" type="textarea" maxLength={3000}/>
              <button className="fr-primary" disabled={busy}>Approve listing</button></form>}
          </div>}
          {data?.user.admin && project.approved_listing && project.status==="under review" && data.applications.filter(a=>a.project_id===project.id).map(a=>
            <article key={a.user_id} className="fr-panel"><b>{a.display_name||"Applicant"}</b><p>{a.message}</p>
            <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"assign",projectId:project.id,userId:a.user_id,mentorId:value(f,"mentor"),mentorScope:value(f,"mentorScope")});})}>
              <label>Mentor (optional)<select name="mentor"><option value="">None</option>{data.profiles.filter(p=>p.mentor_status==="approved").map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></label>
              <Field label="Mentor review scope (required if assigning a mentor)" name="mentorScope" required={false} type="textarea"/><button className="fr-primary" disabled={busy}>Assign freelancer</button></form></article>)}
          {project.client_id===data?.user.id && project.status==="assigned" && project.client_payment!=="paid" && <div className="fr-panel">
            <p>Budget {money(project.budget_paise)} + fee {money(Math.round(Number(project.budget_paise)*project.fee_bps/10000))}</p>
            <b>Total {money(Number(project.budget_paise)+Math.round(Number(project.budget_paise)*project.fee_bps/10000))}</b>
            <p className="fr-muted">{!data?.paymentConfigured ? "Razorpay setup required." : data.paymentMode==="test" ? "Test mode · no real payment." : "Live payment"}</p>
            <div className="fr-actions"><button className="fr-primary" disabled={busy||!data?.paymentConfigured} onClick={()=>void run(()=>pay(project.id))}>Open Razorpay checkout</button></div>
          </div>}
          {project.freelancer_id===data?.user.id && project.status==="assigned" && project.client_payment==="paid" && <button className="fr-primary" disabled={busy} onClick={()=>void act("start",project.id)}>Start work</button>}
          <h3>Files</h3>{data?.files.filter(f=>f.project_id===project.id).map(f=><p key={f.id}><a className="fr-link" href={"/api/freelance/files?id="+f.id}>{f.filename}</a></p>)}
          {!["completed","cancelled"].includes(project.status) && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{const file=f.get("file");if(!(file instanceof File)||!file.size)throw new Error("Choose a file.");await upload(project.id,file);})}>
            <label>Upload PDF, PNG or JPEG<input type="file" name="file" accept="application/pdf,image/png,image/jpeg" required/></label><button className="fr-outline" disabled={busy}>Upload file</button></form>}
          {project.freelancer_id===data?.user.id && ["in progress","revision requested"].includes(project.status) &&
            <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"deliver",projectId:project.id,body:value(f,"body")});})}>
              <Field label="Delivery notes" name="body" type="textarea"/><button className="fr-primary" disabled={busy}>Submit delivery</button></form>}
          {project.client_id===data?.user.id && project.status==="delivered" && <div className="fr-panel">
            <button className="fr-primary" disabled={busy} onClick={()=>void act("complete",project.id)}>Approve delivery</button>
            {project.revisions_used<project.revision_limit && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"revision",projectId:project.id,body:value(f,"body")});})}>
              <Field label="Revision request" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Request revision</button></form>}
          </div>}
          {data?.user.admin && project.status==="completed" && project.payout_status==="pending" && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"payout",projectId:project.id,reference:value(f,"reference")});})}>
            <Field label="External payout reference" name="reference"/><button className="fr-outline" disabled={busy}>Record completed payout</button></form>}
          {project.status==="completed" && [project.client_id,project.freelancer_id].includes(data?.user.id) && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"review_project",projectId:project.id,rating:Number(value(f,"rating")),body:value(f,"body")});})}>
            <label>Rating<select name="rating">{[5,4,3,2,1].map(n=><option key={n}>{n}</option>)}</select></label><Field label="Review" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Submit review</button></form>}
          {project.mentor_id===data?.user.id && ["in progress","delivered","revision requested"].includes(project.status) && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"mentor_comment",projectId:project.id,strengths:value(f,"strengths"),improvements:value(f,"improvements"),nextStep:value(f,"nextStep")});})}>
            <Field label="Strengths" name="strengths" type="textarea"/><Field label="Improvements" name="improvements" type="textarea"/><Field label="Next step" name="nextStep" type="textarea"/><button className="fr-outline" disabled={busy}>Post feedback</button></form>}
          <h3>Reviews</h3>{data?.reviews.filter(r=>r.project_id===project.id).map(r=><p key={r.author_id}>{r.rating}/5 · {r.body}</p>)}
          <h3>Activity</h3>{data?.events.filter(e=>e.project_id===project.id).map(e=><p key={e.id}><b>{e.kind}</b> · {e.body}</p>)}
          <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"comment",projectId:project.id,body:value(f,"body")});})}>
            <Field label="Comment" name="body" type="textarea"/><button className="fr-outline" disabled={busy}>Post comment</button></form>
          {["submitted","under review","assigned"].includes(project.status) && project.client_payment==="unpaid" && (project.client_id===data?.user.id || data?.user.admin) &&
            <button className="fr-outline" disabled={busy} onClick={()=>void act("cancel",project.id)}>Cancel request</button>}
        </>}
      </section>}
      {tab==="support" && data && <section><h1>Support</h1><form className="fr-form fr-panel" onSubmit={e=>submitForm(e,async f=>{await action({action:"support",kind:value(f,"kind"),projectId:value(f,"project"),body:value(f,"body")});})}>
        <label>Request type<select name="kind"><option value="support">Support</option><option value="report">Report</option><option value="dispute">Dispute</option></select></label>
        <label>Project (optional)<select name="project"><option value="">General</option>{data.projects.filter(p=>p.workspace).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
        <Field label="Details" name="body" type="textarea" maxLength={4000}/><button className="fr-primary" disabled={busy}>Send request</button></form></section>}
      {tab==="policies" && <section><h1>Policies</h1><div className="fr-actions">{policies.map(p=><button className="fr-outline" key={p.slug} onClick={()=>setPolicy(p.slug)}>{p.title}</button>)}</div>
        {policies.filter(p=>p.slug===policy).map(p=><article className="fr-panel" key={p.slug}><h2>{p.title}</h2><p>{p.body}</p><Link className="fr-link" href={"/freelance/policies/"+p.slug}>Open policy page</Link>
          {data?.user.admin && <form className="fr-form" onSubmit={e=>submitForm(e,async f=>{await action({action:"policy",slug:p.slug,body:value(f,"body")});setPolicies(old=>old.map(x=>x.slug===p.slug?{...x,body:value(f,"body")}:x));})}>
            <Field label="Edit policy" name="body" type="textarea" defaultValue={p.body} maxLength={15000}/><button className="fr-primary" disabled={busy}>Save policy</button></form>}
        </article>)}
      </section>}
      {tab!=="home" && tab!=="policies" && !data && !loading && <p><Link className="fr-link" href="/login?redirectUrl=%2Ffreelance">Sign in to continue</Link></p>}
    </main>
    <footer className="fr-footer"><Link href="/myra">Myra personal workspace</Link><Link href="/workspace?mode=student">Switch to student workspace</Link><span>Edworld Freelance</span><div className="fr-actions">
      <a href={backUrl}>Back to Edworld</a>
      <button onClick={()=>{setPolicy("privacy");go("policies");}}>Policies & terms</button>
      <button onClick={()=>data?go("support"):window.location.assign("/login?redirectUrl=%2Ffreelance")}>Support</button></div></footer>
  </div>;
}

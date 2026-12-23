"use client";
import {useEffect,useState} from "react";
import { Instagram, ArrowUpRight } from "lucide-react";
import styles from "./campaign.module.css";

import { briefs } from "./briefs";

export function remaining(now:number) {
  const start=Date.parse("2027-01-23T18:00:00+05:30");
  const end=start+86400000;
  const seconds=Math.max(0,Math.ceil(((now<start?start:end)-now)/1000));
  return {label:now<start?"Starts in":now<end?"Build time left":"Event ended",
    values:[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]};
}

function Countdown(){
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{
    const tick=()=>setNow(Date.now());
    tick();
    const timer=window.setInterval(tick,1000);
    return ()=>window.clearInterval(timer);
  },[]);
  const clock=now===null?null:remaining(now);
  return <div className={styles.clock} role="timer">
    <b>{clock?.label??"23 Jan · 6 PM IST"}</b>
    {["Days","Hours","Min","Sec"].map((unit,i)=><div key={unit}>
      <strong>{clock?String(clock.values[i]).padStart(2,"0"):"––"}</strong>{unit}
    </div>)}
  </div>;
}

export default function Campaign({closed,enrolled,rubric}:{closed:boolean;enrolled:boolean;rubric?:{version:number;criteria:{key:string;label:string;weight:number}[]}|null}){
  const [query,setQuery]=useState("");
  const matches=briefs.filter(row=>row.join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className={styles.campaign}>
    <div className={styles.hero}>
      <div className={styles.brand}><a href="https://www.edworld.co.in">EDWORLD CO.</a> <span>ONLINE / 2027</span></div>
      <h1>ED<span>THON</span></h1>
      <div className={styles.photo} role="img" aria-label="Students building a project together"/>
      <div className={styles.caption}>
        <strong>24 hours. One working demo.</strong>
        <p>23–24 January 2027 · 6 PM to 6 PM IST</p>
        <p>Online · 1–4 students · Free entry</p>
        <a href="#registration">{enrolled ? "View my team" : closed ? "Registration closed" : "Register your team"} ↓</a>
        <a className={styles.url} href="https://edthon.edworld.co.in">edthon.edworld.co.in ↗</a>
      </div>
    </div>
    <Countdown/>
    <nav className={styles.links} aria-label="EdThon sections">
      <a href="#challenges">Challenges</a><a href="#rewards">What you get</a><a href="#judging">Judging criteria</a><a href="#steps">How to enter</a><a href="#faq">FAQs</a><a href="#registration">Registration ↓</a>
    </nav>
    <aside className={styles.social} aria-label="EdThon Instagram updates">
      <div><strong>Follow the EdThon journey</strong><p>Find event updates on Instagram. Following is optional.</p></div>
      <a href="https://www.instagram.com/edworld.co.in/" target="_blank" rel="noopener noreferrer">
        <Instagram size={20} aria-hidden="true"/> Follow @edworld.co.in <ArrowUpRight size={18} aria-hidden="true"/>
      </a>
    </aside>
    <div className={styles.briefs}>
      <h2 id="challenges">Pick a problem</h2>
      <p>Build solo or bring up to three teammates. Choose one challenge and show how your prototype handles the tricky part.</p>
      <input className={styles.search} type="search" aria-label="Search problem statements" placeholder="Search by topic or ID, e.g. PS07" value={query} onChange={e=>setQuery(e.target.value)}/>
      <p role="status">{matches.length ? matches.length+" of "+briefs.length+" challenges" : "No matches. Try another topic or clear the search."}</p>
      {matches.map(([id,title,problem,goal,example])=><details key={id} id={id}>
        <summary>{id} — {title}</summary>
        <p><b>Problem</b> {problem}</p>
        <p><b>What to build</b> {goal}</p>
        <p><b>Example</b> {example}</p>
        <a href="#registration">Register your team ↓</a>
      </details>)}
      <h2 id="rewards">What you get</h2>
      <ul>
        <li><strong>For every verified participant</strong> — a personalised EdWorld Co. participation certificate, emailed after the organiser records the final result.</li>
        <li><strong>For winners</strong> — a winner certificate and ChatGPT Plus, provided by the EdWorld organising team.</li>
      </ul>
      <p>The organising team will contact winners with the ChatGPT Plus redemption details.</p>
      <h2 id="judging">Judging criteria</h2>
      {rubric ? <><p>Published rubric version {rubric.version}. Project scores assess the team submission. Individual contribution reviews are separate.</p><ul>{rubric.criteria.map(c=><li key={c.key}>{c.label}: {c.weight}%</li>)}</ul><p>Each criterion is scored 0–5: 0 = no evidence, 1 = limited, 2 = developing, 3 = adequate, 4 = strong, 5 = exceptional.</p><p>Total out of 100 = sum((score / 5) × criterion weight). Scores do not automatically determine awards.</p></> : <p>The organiser has not published judging criteria for this event yet.</p>}
      <h2 id="steps">How to enter</h2>
      <ol><li>Register and invite your teammates by email. Each person confirms their details.</li><li>Once everyone confirms, your team is enrolled for free.</li><li>Upload a PowerPoint or PDF pitch. Include your problem ID (PS01–PS18). Explain the problem, your approach and what you’ll demonstrate.</li><li>After slide approval, submit your GitHub repository or Vercel demo.</li></ol>
      <h2 id="faq">Before you register</h2>
      <details><summary>Can I join solo?</summary><p>Yes. Enter a team name and leave the teammate emails blank. Registration is free for everyone.</p></details>
      <details><summary>When does registration close?</summary><p>All teammates must confirm their details before 6 PM IST on 23 January 2027.</p></details>
      <details><summary>What files do we need?</summary><p>Prepare one .ppt, .pptx or .pdf up to 4 MB. After approval the lead can paste a GitHub repository or a live Vercel link. Submit before 6 PM IST on 24 January.</p></details>
      <details><summary>My invitation is missing. What can I do?</summary><p>Check spam and confirm the email address with your lead. The lead can resend pending invitations from the team section below.</p></details>
      <p>Need help? <a href="mailto:office@edworld.co.in">office@edworld.co.in</a></p>
    </div>
  </div>
}

"use client";
import {useEffect,useState} from "react";
import styles from "./campaign.module.css";

const briefs = [
  [
    "PS01",
    "Deepfake Detection and Media Authenticity Verification",
    "AI tools can now create realistic-looking images, videos and voice recordings. People may share manipulated media as real, making it harder to trust what we see online and easier to spread misinformation or impersonation.",
    "Identify whether an image, video or audio clip may have been artificially created or manipulated. The system should analyse the uploaded media and show a result with clues that help users judge whether it is trustworthy.",
    "A user uploads a suspicious video of a public figure and receives an authenticity-risk report."
  ],
  [
    "PS02",
    "Fake Job and Internship Offer Detection and Verification",
    "Students and job seekers receive fake internship and job offers through email, messaging apps and social media. Scammers may ask for registration fees, personal documents or bank details, while pretending to represent genuine companies.",
    "Help students and job seekers check whether a job or internship offer is genuine. The platform can examine company details, email addresses, offer letters, payment requests and suspicious wording to flag possible scams.",
    "A student uploads an internship offer asking for a registration fee; the platform highlights the warning signs."
  ],
  [
    "PS03",
    "Agricultural Produce Price Intelligence and Market Access",
    "Farmers often do not have clear, timely information about prices in different markets. They may depend on middlemen, travel to a market without knowing the current price, or sell produce at a low price because comparing buyers is difficult.",
    "Help farmers understand current market prices and choose where to sell their crops. The platform can compare prices across nearby markets, show trends and connect farmers with buyers.",
    "A tomato farmer compares prices in nearby markets and identifies the market offering a better price."
  ],
  [
    "PS04",
    "Urban Flood Prediction and Localised Waterlogging Alerts",
    "Heavy rain can overwhelm drains and low-lying areas, causing roads and neighbourhoods to flood. In many places, people receive warnings too late or do not know which specific streets are likely to become unsafe.",
    "Predict which streets or neighbourhoods may experience flooding or waterlogging during heavy rain. Use rainfall, location, drainage and past flood information to display risk areas and send local alerts.",
    "Before heavy rainfall, residents receive an alert that a low-lying road may become waterlogged."
  ],
  [
    "PS05",
    "Smart Water Leakage Detection and Distribution Monitoring",
    "Water can be lost through leaking or damaged pipelines, sometimes for a long time before anyone notices. Water departments may not have continuous, location-specific information to identify leaks quickly, leading to wasted water and supply interruptions.",
    "Detect possible leaks or unusual water loss in pipelines by monitoring flow, pressure or sensor readings. Help water departments locate problem areas and prioritise repairs.",
    "A sudden drop in pressure with continuous water flow suggests a pipeline leak in a particular area."
  ],
  [
    "PS06",
    "Skill Gap Identification and Personalised Learning Pathways",
    "Many students finish courses without knowing whether their skills match the requirements of the jobs they want. Job descriptions can ask for skills they have not learned, while students may spend time on unrelated courses without a clear learning plan.",
    "Compare a student's existing skills with the skills needed for a chosen job or career. Identify missing skills and recommend a practical learning plan, courses and projects.",
    "A student aiming for a frontend developer role is advised to learn React and build a project after a skill assessment."
  ],
  [
    "PS07",
    "Food Waste Redistribution and Surplus Food Logistics",
    "Edible food is thrown away by events, restaurants, shops and households while people nearby may need food. Donors and NGOs often lack a reliable way to find surplus food, confirm that it is safe, and arrange collection before it spoils.",
    "Connect restaurants, shops, event organisers or households that have safe surplus food with NGOs and people who can use it. Coordinate pickup, availability and timely delivery to reduce food waste.",
    "A wedding venue lists extra food, and a nearby NGO receives a notification to arrange collection."
  ],
  [
    "PS08",
    "Counterfeit Product Detection and Consumer Verification",
    "Fake products can be sold through shops and online marketplaces using copied packaging, labels or codes. Consumers may not know how to verify a product, and a copied barcode or QR code can make a counterfeit item appear genuine.",
    "Help consumers check whether a product may be fake by verifying its QR code, barcode, serial number, packaging details or seller information against trusted records.",
    "A customer scans a product code and sees whether the product details match the manufacturer's information."
  ],
  [
    "PS09",
    "Intelligent Public Grievance Classification, Routing and Resolution Monitoring",
    "People submit complaints about public services but may not know which department is responsible, where to submit the complaint, or what happens after submission. Complaints can be misrouted, delayed or left without clear status updates and accountability.",
    "Make it easier for people to submit complaints about public services and help officials send each complaint to the correct department. Track its progress so people can see whether it has been addressed.",
    "A complaint about irregular garbage collection is automatically routed to the sanitation department and tracked until closure."
  ],
  [
    "PS10",
    "Predictive Industrial Maintenance for Equipment Reliability",
    "Machines in factories and other industrial settings can fail unexpectedly. Breakdowns may stop production, damage equipment and create safety risks; many maintenance teams still rely heavily on fixed schedules or react only after a fault occurs.",
    "Use machine or sensor data to identify signs that industrial equipment may fail. Alert maintenance teams early so they can inspect or repair machines before a breakdown occurs.",
    "Unusual vibration and temperature readings trigger an early warning for a factory motor."
  ],
  [
    "PS11",
    "AI-Powered Digital Scam Detection and Safe Response Assistant",
    "People receive phishing links, fake bank alerts, impersonation messages, fraudulent payment requests and scam calls. These messages are designed to create urgency or trust, and users may lose money or reveal passwords, OTPs and personal information before recognising the fraud.",
    "Help users recognise suspicious messages, links, calls or online payment requests. Explain the warning signs and suggest safe next steps, such as not sharing OTPs or reporting the incident.",
    "A user pastes a message claiming to be from a bank; the tool flags the suspicious link and urgent language."
  ],
  [
    "PS12",
    "Smart Healthcare Accessibility and Care Navigation Platform",
    "People may struggle to identify the right healthcare facility, understand which services are available, or find accessible care nearby. Information can be scattered, outdated or difficult to compare, creating delays and confusion when seeking routine care.",
    "Help people find suitable healthcare services and understand where to go for their needs. The platform can show nearby facilities, available services, accessibility information and guidance on the next step.",
    "A user searches for a nearby clinic that provides a particular service and checks its location and timings."
  ],
  [
    "PS13",
    "Intelligent Emergency Ambulance Coordination and Dispatch Support",
    "During emergencies, dispatchers need to quickly understand the incident location and which ambulances are available and suitable. Fragmented information, traffic and poor coordination can make it difficult to assign and route an ambulance efficiently.",
    "Help dispatchers identify suitable nearby ambulances and coordinate their assignment to emergencies. Show ambulance locations, availability and routes so response coordination can be faster.",
    "When a mock emergency is reported, the system recommends the nearest available ambulance and displays its route."
  ],
  [
    "PS14",
    "Smart Blood Donor Discovery and Emergency Blood Transportation Coordination",
    "When blood is urgently needed, families and hospitals may have to contact many people manually to find an eligible donor. Donor availability, blood-group compatibility, location and transport coordination are not always easy to confirm quickly.",
    "Help hospitals or patients find potential blood donors with a matching blood group and coordinate communication and transportation. Protect donor privacy and make sure availability is confirmed before relying on a match.",
    "A hospital posts an urgent need for a blood group, and eligible nearby registered donors can be contacted."
  ],
  [
    "PS15",
    "Smart Road Accident Risk Identification and Prevention",
    "Some roads and junctions repeatedly experience crashes because of factors such as poor road design, weak lighting, unsafe crossings, speeding or confusing layouts. Authorities and road users may lack an easy way to identify and prioritise these high-risk locations using available data.",
    "Identify roads or locations where accidents are more likely by analysing accident history, road conditions, traffic and environmental factors. Show high-risk areas and suggest preventive actions.",
    "A map highlights a junction with repeated accidents so authorities can consider better signs or traffic controls."
  ],
  [
    "PS16",
    "AI-Based Crop Disease Identification and Farmer Advisory",
    "Crop diseases and pest damage can spread and reduce yields if farmers do not recognise symptoms early. Farmers may have limited access to timely expert advice, and symptoms that look similar can lead to incorrect treatment decisions.",
    "Help farmers identify possible crop diseases from photos of affected leaves or plants. Provide likely disease information and practical next-step guidance, while encouraging expert confirmation for serious cases.",
    "A farmer uploads a photo of a diseased chilli leaf and receives possible causes and suggested precautions."
  ],
  [
    "PS17",
    "Smart Academic Resource Discovery and Knowledge-Sharing Platform",
    "Study materials are spread across messaging groups, websites, drives and individual student collections. Students may waste time searching, struggle to judge whether a resource is useful or reliable, and find it difficult to share organised materials with classmates.",
    "Help students find useful study materials, notes, explanations and learning resources in one place. Organise resources by subject or topic and allow students to share and discover helpful content.",
    "A student searches for DBMS normalisation and finds relevant notes, videos and peer-shared explanations."
  ],
  [
    "PS18",
    "Public Infrastructure Issue Reporting and Maintenance Tracking",
    "Potholes, broken streetlights, damaged footpaths, overflowing drains and other public infrastructure issues may remain unresolved because reports are scattered across channels or lack clear location details. Residents often cannot track who is responsible or whether a repair has actually been completed.",
    "Allow residents to report physical infrastructure problems such as potholes, broken streetlights, damaged footpaths or overflowing bins. Map each issue, assign it to a maintenance team and show repair progress with evidence.",
    "A resident uploads a pothole photo with its location and later checks whether the repair has been completed."
  ]
];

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

export default function Campaign({fee,closed,enrolled}:{fee:string;closed:boolean;enrolled:boolean}){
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
        <p>Online · 1–4 students · {fee} per team</p>
        <a href="#registration">{enrolled ? "View my team" : closed ? "Registration closed" : "Register your team"} ↓</a>
        <a className={styles.url} href="https://edthon.edworld.co.in">edthon.edworld.co.in ↗</a>
      </div>
    </div>
    <Countdown/>
    <nav className={styles.links} aria-label="EdThon sections">
      <a href="#challenges">Challenges</a><a href="#steps">How to enter</a><a href="#faq">FAQs</a><a href="#registration">Registration ↓</a>
    </nav>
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
      <h2 id="steps">How to enter</h2>
      <ol><li>Register and invite your teammates by email. Each person confirms their details.</li><li>The lead pays {fee} once for the team. Start checkout at least 16 minutes before the deadline.</li><li>Upload a PowerPoint or PDF pitch. Include your problem ID (PS01–PS18). Explain the problem, your approach and what you’ll demonstrate.</li><li>After slide approval, submit your GitHub repository or Vercel demo.</li></ol>
      <h2 id="faq">Before you register</h2>
      <details><summary>Can I join solo?</summary><p>Yes. Enter a team name and leave the teammate emails blank. The same {fee} covers one to four people.</p></details>
      <details><summary>When should we pay?</summary><p>Confirm every teammate first. The lead must start checkout before 5:44 PM IST on 23 January. Finish payment before 6 PM IST.</p></details>
      <details><summary>What files do we need?</summary><p>Prepare one .ppt, .pptx or .pdf up to 4 MB. After approval the lead can paste a GitHub repository or a live Vercel link. Submit before 6 PM IST on 24 January.</p></details>
      <details><summary>My invitation is missing. What can I do?</summary><p>Check spam and confirm the email address with your lead. The lead can resend pending invitations from the team section below.</p></details>
      <p>Need help? <a href="mailto:office@edworld.co.in">office@edworld.co.in</a></p>
    </div>
  </div>
}

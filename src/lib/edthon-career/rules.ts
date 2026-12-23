export const defaultRubric = [
 {key:"problem",label:"Problem understanding",weight:25}, {key:"solution",label:"Working solution",weight:30},
 {key:"testing",label:"Testing and validation",weight:20}, {key:"originality",label:"Originality",weight:15},
 {key:"presentation",label:"Presentation",weight:10},
];
export const guidance=["No evidence","Limited","Developing","Adequate","Strong","Exceptional"];
export function text(value:unknown,max=3000){if(typeof value!=="string" || value.trim().length>max)throw Error("Invalid text");return value.trim();}
export function safeEvidence(value:unknown){
 if(!Array.isArray(value)||value.length>12)throw Error("Use at most 12 evidence links");
 return value.map(item=>{const url=new URL(text(item.url,2000));if(url.protocol!=="https:"||url.username||url.password)throw Error("Use HTTPS evidence URLs without credentials");return {url:url.href,description:text(item.description,300)};});
}
export function contribution(input:Record<string,unknown>){
 const result={role:text(input.role,100),work:text(input.work),skills:text(input.skills,1500),reflection:text(input.reflection,1500),evidence:safeEvidence(input.evidence)};
 if(!result.role||!result.work||!result.skills||!result.evidence.length||result.evidence.some(e=>!e.description))throw Error("Complete role, work, skills and described evidence");
 return result;
}
export function score(criteria:typeof defaultRubric,scores:Record<string,unknown>){
 if(criteria.reduce((sum,c)=>sum+c.weight,0)!==100)throw Error("Invalid rubric weights");
 let total=0;for(const c of criteria){const n=scores[c.key];if(typeof n!=="number"||!Number.isInteger(n)||n<0||n>5)throw Error("Score each criterion from 0 to 5");total+=(n/5)*c.weight;}return Math.round(total*100)/100;
}
export function publicSnapshot(snapshot:Record<string,any>){
 // Explicit allowlist. No contact details, review drafts or internal notes.
 return {passportId:snapshot.passportId,version:snapshot.version,name:snapshot.name,institution:snapshot.institution,course:snapshot.course,
 event:snapshot.event,dates:snapshot.dates,problem:snapshot.problem,team:snapshot.team,project:snapshot.project,projectSummary:snapshot.projectSummary,
 contribution:snapshot.contribution,feedback:snapshot.feedback,result:snapshot.result,summary:snapshot.summary,resumeBullet:snapshot.resumeBullet,nextStep:snapshot.nextStep,issuedAt:snapshot.issuedAt};
}

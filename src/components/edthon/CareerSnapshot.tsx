function externalUrl(value:unknown){
 try{const url=new URL(String(value));return url.protocol==='https:'&&!url.username&&!url.password?url.href:undefined;}catch{return undefined;}
}
export default function CareerSnapshot({data}:{data:Record<string,any>}){
 return <article className="space-y-4 break-words">
  <h2 className="text-2xl font-bold">{data.name}</h2><p>{data.institution} · {data.course}</p>
  <p>{data.passportId} · Version {data.version} · Issued {data.issuedAt}</p>
  <p>{data.event} · {data.problem} · Team {data.team}</p>
  {data.contribution && <section><h3 className="font-bold">Student confirmed contribution</h3><p>{data.contribution.role}</p><p className="whitespace-pre-wrap">{data.contribution.work}</p><p>Skills and evidence: {data.contribution.skills}</p><p>{data.contribution.reflection}</p>
    <ul>{data.contribution.evidence?.map((e:any,i:number)=><li key={i}><a href={externalUrl(e.url)} target="_blank" rel="noopener noreferrer" className="underline">{e.description}</a></li>)}</ul></section>}
  <section><h3 className="font-bold">Published individual feedback</h3>{!data.feedback?.length?<p>Not reviewed</p>:data.feedback.map((f:any,i:number)=><div key={i} className="border-t py-3"><p>Reviewer reviewed · {f.reviewer} · {String(f.reviewedAt)} · Rubric {f.rubricVersion}</p><p>Evidence checked: {f.evidence}</p><p>Strengths: {f.strengths}</p><p>Priority improvement: {f.improvement}</p><p>Next step: {f.next}</p></div>)}</section>
  <p>EdWorld confirmed: {data.result?.recognition||'No recognition recorded'}</p>
  {externalUrl(data.project) && <a href={externalUrl(data.project)} target="_blank" rel="noopener noreferrer" className="underline">Project link</a>}
  <p>{data.projectSummary}</p><h3 className="font-bold">Portfolio summary</h3><p>{data.summary}</p><h3 className="font-bold">Resume bullet</h3><p>{data.resumeBullet}</p><p>Next: {data.nextStep}</p>
  <p>This record does not confer an academic qualification or guarantee employment.</p>
 </article>;
}

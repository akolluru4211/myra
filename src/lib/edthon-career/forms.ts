import { act, actor } from "./service";
export async function runForm(form:FormData){
 const a=await actor();if(!a)throw Error("Sign in required");
 const input:Record<string,any>={};for(const [key,value] of Array.from(form.entries()))input[key]=String(value);
 for(const key of ['confirm','submit','shareReviewer','allowName'])input[key]=form.get(key)==='on';
 if(form.has('evidenceLinks'))input.evidence=String(form.get('evidenceLinks')).split(/\r?\n/).filter(Boolean).map(line=>{const [url,...description]=line.split(' | ');return {url,description:description.join(' | ')};});
 if(input.op==='review'){const [target,expectedVersion]=String(form.get('target')||'').split('|');input.member=target==='project'?null:target;input.expectedVersion=expectedVersion;}
 input.scores=Object.fromEntries(['problem','solution','testing','originality','presentation'].map(key=>[key,!form.has(key)||form.get(key)===''?null:Number(form.get(key))]));
 return act(a,String(form.get('op')),input);
}

'use client';
import {Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {useSearchParams,useRouter} from 'next/navigation';
import Link from 'next/link';
function Workspace(){
 const params=useSearchParams(),router=useRouter();const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const started=useRef(false);
 const choose=useCallback(async(workspace:string)=>{setBusy(true);setError('');try{
 const r=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({workspace})});
 if(r.status===401){router.replace('/login?next='+encodeURIComponent('/workspace?mode='+workspace));return;}
 const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save your workspace.');window.dispatchEvent(new CustomEvent('edworld-workspace-changed',{detail:d.workspace}));
 // A prior workspace may have cached a dashboard redirect. Start a fresh document
 // only when switching workspace; regular project and task actions remain in place.
 window.location.replace(d.destination);
 }catch(e){setError(e instanceof Error?e.message:'Could not save your workspace.');}finally{setBusy(false);}},[router]);
 useEffect(()=>{const mode=params.get('mode');if(mode==='student'||mode==='freelancer'){if(!started.current){started.current=true;void choose(mode);}return;}let active=true;fetch('/api/workspace').then(async r=>{
 if(r.status===401){router.replace('/login?next=%2Fworkspace');return;}const d=await r.json();if(r.ok&&active)router.replace(d.destination||(d.workspace==='freelancer'?'/freelance':'/dashboard'));
 }).catch(()=>setError('Choose your workspace to continue.'));return()=>{active=false;};},[params,router,choose]);
 return <main className="mx-auto max-w-2xl p-6 sm:p-10"><h1 className="text-3xl font-semibold">Your EdWorld workspace</h1><p className="my-4">One account. Choose the tools you want to use first.</p>
 <div className="grid gap-4 sm:grid-cols-2"><button disabled={busy} className="btn-secondary p-5 text-left" onClick={()=>void choose('student')}>Student<span className="block mt-2 font-normal">Learn, build, prepare for work and post a gig requirement.</span></button>
 <button disabled={busy} className="btn-primary p-5 text-left" onClick={()=>void choose('freelancer')}>Freelancer<span className="block mt-2 font-normal">Find gigs, apply and manage client projects.</span></button></div>
 {busy&&<p role="status" className="mt-4">Opening your workspace…</p>}{error&&<p role="alert" className="mt-4">{error}</p>}
 <Link className="inline-block py-4 underline" href="/">Back to EdWorld</Link></main>;
}
export default function Page(){return <Suspense fallback={<p>Loading workspace…</p>}><Workspace/></Suspense>;}

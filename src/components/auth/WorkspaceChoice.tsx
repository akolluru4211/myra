'use client';
import {useRouter,useSearchParams,usePathname} from 'next/navigation';
export default function WorkspaceChoice(){
 const router=useRouter(),params=useSearchParams(),path=usePathname();
 if(!['/','/login','/signup','/auth/login','/auth/signup'].includes(path))return null;
 const target=params.get('next')||params.get('redirectUrl')||'';const freelancer=target.includes('mode=freelancer')||target.startsWith('/freelance');
 return <fieldset className="my-4"><legend className="mb-2 text-sm font-semibold">I’m here as a</legend><div className="grid grid-cols-2 gap-2">
 {(['student','freelancer'] as const).map(mode=><button type="button" key={mode} aria-pressed={(mode==='freelancer')===freelancer}
 className={(mode==='freelancer')===freelancer?'btn-primary':'btn-secondary'} onClick={()=>{const q=new URLSearchParams(params.toString());q.delete('redirectUrl');q.set('next','/workspace?mode='+mode);router.replace(path+'?'+q.toString(),{scroll:false});}}>{mode==='student'?'Student':'Freelancer'}</button>)}</div></fieldset>;
}

'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import {useAuth} from '@/lib/auth-context';
const studentAreas=['dashboard','learn','dsa','daily','aptitude','squads','network','projects','edbuild','interviews','resumes','student-record','jobs','internships','opportunities'];
export default function WorkspaceRouting(){
 const {user}=useAuth(),path=usePathname(),router=useRouter();const [mode,setMode]=useState('');
 const version=useRef(0);
 useEffect(()=>{const changed=(event:Event)=>{version.current++;setMode((event as CustomEvent).detail);};window.addEventListener('edworld-workspace-changed',changed);return()=>window.removeEventListener('edworld-workspace-changed',changed);},[]);
 useEffect(()=>{let active=true;const current=++version.current;setMode('');if(user?.uid)fetch('/api/workspace').then(async r=>{if(r.ok&&active&&current===version.current)setMode((await r.json()).workspace);}).catch(()=>{});return()=>{active=false;};},[user?.uid]);
 useEffect(()=>{if(mode==='freelancer'&&studentAreas.includes(path.split('/')[1]))router.replace('/freelance');},[mode,path,router]);
 return null;
}

import {queryDb} from '@/lib/db-server';
import {actor,publicPassport} from '@/lib/edthon-career/service';
import {passportPdf} from '@/lib/edthon-career/pdf';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 try{
  const a=await actor();if(!a)return new Response(null,{status:401});
  const params=new URL(req.url).searchParams,slides=params.get('slides'),issue=params.get('issue');
  const uuid=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if(slides){
   if(!uuid.test(slides))return new Response(null,{status:400});
   const {rows:[r]}=await queryDb(`select r.deck,r.deck_type from public.edthon_entries r where r.id=$1 and r.refunded_at is null and ($3::boolean or exists(select 1 from public.edthon_review_assignments x where x.entry_id=r.id and x.reviewer_id=$2))`,[slides,a.id,a.admin]);
   if(!r?.deck)return new Response(null,{status:404});
   return new Response(new Uint8Array(r.deck),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="edthon-slides.'+(['pdf','ppt','pptx'].includes(r.deck_type)?r.deck_type:'bin')+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(!issue||!uuid.test(issue))return new Response(null,{status:400});
  const {rows:[r]}=await queryDb('select i.snapshot from public.edthon_passport_issues i join public.edthon_members m on m.id=i.member_id where i.id=$1 and m.user_id=$2',[issue,a.id]);if(!r)return new Response(null,{status:404});
  const token=params.get('share');let url:string|undefined;
  if(token){const shared=await publicPassport(token);if(shared?.passportId===r.snapshot.passportId&&shared?.version===r.snapshot.version)url='https://www.edworld.co.in/ed-thon/passports/'+token;}
  const pdf=await passportPdf(r.snapshot,url);
  return new Response(new Uint8Array(pdf),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="edthon-career-passport.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response('Passport or slides are temporarily unavailable. Please retry.',{status:503});}
}

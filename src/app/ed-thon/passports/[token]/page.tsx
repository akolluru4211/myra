import {notFound} from 'next/navigation';
import Image from 'next/image';
import QRCode from 'qrcode';
import {publicPassport} from '@/lib/edthon-career/service';
import CareerSnapshot from '@/components/edthon/CareerSnapshot';
export const dynamic='force-dynamic';
export const metadata={title:'Shared EdThon Career Passport',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Shared({params}:{params:{token:string}}){
 let data;try{data=await publicPassport(params.token);}catch{return <main className="p-6"><h1>Passport temporarily unavailable</h1><p>Please retry later.</p></main>;}
 if(!data)notFound();
 const url='https://www.edworld.co.in/ed-thon/passports/'+params.token;
 const qr=await QRCode.toDataURL(url,{width:200,margin:2});
 return <main className="mx-auto max-w-3xl p-6 space-y-6"><h1 className="text-3xl font-bold">EdThon Career Passport</h1><CareerSnapshot data={data}/><Image src={qr} unoptimized alt="QR code opening this shared passport" width={200} height={200}/><p>The QR code opens this shared record. It does not verify claims beyond the displayed review labels. This link can be revoked by the student.</p></main>;
}

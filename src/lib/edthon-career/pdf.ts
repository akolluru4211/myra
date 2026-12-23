import { jsPDF } from "jspdf";
import QRCode from "qrcode";
export async function passportPdf(s:Record<string,any>,publicUrl?:string){
 const doc=new jsPDF({unit:'pt',format:'a4'});let y=48;
 const line=(value:string,bold=false)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(bold?12:10);for(const text of doc.splitTextToSize(value,490)){if(y>780){doc.addPage();y=48;}doc.text(text,48,y);y+=15;}};
 line('EdWorld Co. | EdThon Career Passport',true);line(s.name,true);line(s.institution||'');line(`${s.passportId} | Version ${s.version}`);line(`Issued ${s.issuedAt}`);
 line(`${s.event} | ${s.problem}`);line('Event dates: '+(s.dates||[]).map((d:string)=>d?new Date(d).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'Not recorded').join(' to ')+' IST');line(`Team: ${s.team}`);line(`Course: ${s.course||'Not provided'}`);
 line('Individual contribution — Student confirmed',true);
 for(const key of ['role','work','skills','reflection'])if(s.contribution?.[key])line(`${key}: ${s.contribution[key]}`);
 for(const evidence of s.contribution?.evidence||[]){line(evidence.description);link(evidence.url);}
 if(s.project)link(s.project);
 line('Published reviewer feedback',true);if(!s.feedback?.length)line('Not reviewed');
 for(const f of s.feedback||[]){line(`${f.reviewer} | ${f.reviewedAt} | Rubric ${f.rubricVersion}`);line(`Evidence reviewed: ${f.evidence}`);line(`Strengths: ${f.strengths}`);line(`Priority improvement: ${f.improvement}`);line(`Next: ${f.next}`);}
 line(`EdWorld confirmed: ${s.result?.recognition||'No recognition recorded'}`);
 for(const [label,value] of [['Portfolio summary',s.summary],['Resume bullet',s.resumeBullet],['Next learning step',s.nextStep]])if(value){line(label,true);line(value);}
 if(publicUrl){if(y>680){doc.addPage();y=48;}const qr=await QRCode.toDataURL(publicUrl,{width:200,margin:1});doc.addImage(qr,'PNG',48,y,80,80);y+=95;link(publicUrl);line('QR opens the shared record. Review labels describe the scope of verification.');}
 line('This passport records evidence and participation. It does not confer a qualification or guarantee employment.');
 function link(url:string){let parsed:URL;try{parsed=new URL(url);}catch{return;}if(parsed.protocol!=='https:'||parsed.username||parsed.password)return;doc.setFont('helvetica','normal');doc.setFontSize(10);for(const part of doc.splitTextToSize(url,490)){if(y>780){doc.addPage();y=48;}doc.textWithLink(part,48,y,{url});y+=15;}}
 return Buffer.from(doc.output('arraybuffer'));
}

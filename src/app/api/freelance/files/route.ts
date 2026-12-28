import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getDbPool } from "@/lib/db-server";
import { identity, sameOrigin, jsonError, fail, uuid, storage, participant } from "@/lib/freelance/server";
export const runtime="nodejs";
export async function POST(req:NextRequest) {
  try {
    sameOrigin(req);
    const user=await identity();
    if (Number(req.headers.get("content-length") || 0)>5300000) fail(413,"Files must be 5 MB or smaller.");
    const form=await req.formData();
    const id=uuid(form.get("projectId"));
    const {rows}=await getDbPool().query("select * from public.freelance_projects where id=$1",[id]);
    if (!rows[0] || !participant(rows[0],user) || rows[0].status==="cancelled" || rows[0].status==="completed") fail(403,"File upload is unavailable for this project.");
    const file=form.get("file");
    if (!(file instanceof File) || !file.size || file.size>5242880) fail(400,"Choose a PDF, PNG or JPEG up to 5 MB.");
    const bytes=Buffer.from(await file.arrayBuffer());
    const types:Record<string,boolean>={
      "application/pdf":bytes.subarray(0,5).toString()==="%PDF-",
      "image/png":bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
      "image/jpeg":bytes[0]===255 && bytes[1]===216 && bytes[2]===255
    };
    if (!types[file.type]) fail(400,"Only valid PDF, PNG and JPEG files are accepted.");
    const objectPath=id+"/"+randomUUID();
    const filename=file.name.replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,120) || "attachment";
    const bucket=storage();
    const upload=await bucket.upload(objectPath,bytes,{contentType:file.type,upsert:false});
    if(upload.error) fail(503,"Private upload failed.");
    try {
      const {rows: saved}=await getDbPool().query("insert into public.freelance_files(project_id,uploader_id,object_path,filename,content_type) values($1,$2,$3,$4,$5) returning id",[id,user.id,objectPath,filename,file.type]);
      return NextResponse.json({id:saved[0].id});
    } catch(e) { await bucket.remove([objectPath]); throw e; }
  } catch(e) { return jsonError(e); }
}
export async function GET(req:NextRequest) {
  try {
    const user=await identity();
    const id=uuid(req.nextUrl.searchParams.get("id"));
    const {rows}=await getDbPool().query(`select f.*,p.client_id,p.freelancer_id,p.mentor_id from public.freelance_files f
      join public.freelance_projects p on p.id=f.project_id where f.id=$1`,[id]);
    const file=rows[0];
    if (!file || !participant(file,user)) fail(404,"File not found.");
    const {data,error}=await storage().download(file.object_path);
    if(error || !data) fail(503,"File unavailable.");
    return new NextResponse(await data.arrayBuffer(),{headers:{
      "Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="'+file.filename+'"',
      "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"
    }});
  } catch(e) {return jsonError(e);}
}

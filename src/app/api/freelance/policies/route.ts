import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";
import { jsonError } from "@/lib/freelance/server";
export const dynamic="force-dynamic";
export async function GET() {
  try { const {rows}=await getDbPool().query("select slug,title,body from public.freelance_policies order by slug"); return NextResponse.json({policies:rows}); }
  catch(e){return jsonError(e);}
}

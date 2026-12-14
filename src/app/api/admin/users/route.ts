import { NextRequest, NextResponse } from "next/server";
import { workspace } from "@/lib/auth/workspace";
import { queryDb } from "@/lib/db-server";
export { GET } from "../directory/route";
export const dynamic = "force-dynamic";

// This control only moves individual accounts between student and business access.
export async function PATCH(req: NextRequest) {
  try {
    const admin = await workspace("admin");
    if (!admin) return NextResponse.json({error:"Administrator access required."},{status:403});
    const { id, role } = await req.json().catch(()=>null) || {};
    if (!["EMPLOYER","STUDENT"].includes(role) || typeof id !== "string" || id===admin.id)
      return NextResponse.json({error:"Choose a student or employer account."},{status:400});
    const result = await queryDb(`WITH changed AS (
      UPDATE public.profiles SET role=$2, is_employer=($2='EMPLOYER')
      WHERE id::text=$1 AND NOT coalesce(is_admin,false)
      AND (($2='EMPLOYER' AND upper(coalesce(role::text,'CLIENT')) IN ('CLIENT','STUDENT'))
        OR ($2='STUDENT' AND upper(role::text)='EMPLOYER'))
      RETURNING id
    ), synced AS (
      UPDATE public.users SET is_employer=($2='EMPLOYER') WHERE id IN (SELECT id FROM changed)
    ) SELECT id FROM changed`, [id,role]);
    if (!result.rowCount) return NextResponse.json({error:"Account unavailable or role changed."},{status:409});
    return NextResponse.json({success:true});
  } catch {
    return NextResponse.json({error:"Could not update business access."},{status:503});
  }
}

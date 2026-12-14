import { NextRequest, NextResponse } from "next/server";
import { workspace } from "@/lib/auth/workspace";
import { queryDb } from "@/lib/db-server";
import { studentListingAllowed } from "@/lib/jobs/student-listing";

export const dynamic = "force-dynamic";
const fail = (error:string,status=400) => NextResponse.json({error},{status});
const unavailable = () => fail("Campaign service unavailable. Try again later.",503);

export async function GET(req:NextRequest) {
  try {
    const review = req.nextUrl.searchParams.get("review") === "1";
    const actor = await workspace(review ? "admin" : "business");
    if (!actor) return fail("Access denied",403);
    const {rows} = await queryDb(`SELECT id,company,title,description,url,expires_at,status
      FROM public.business_ads WHERE ${review ? "expires_at > now() AND status IN ('pending','approved')" : "owner_id=$1"}
      ORDER BY (status='pending') DESC,created_at DESC LIMIT 100`,review ? [] : [actor.id]);
    return NextResponse.json({ads:rows},{headers:{"Cache-Control":"private, no-store"}});
  } catch { return unavailable(); }
}

export async function POST(req:NextRequest) {
  try {
    const actor = await workspace("business");
    if (!actor) return fail("Business account required",403);
    const data = await req.json().catch(()=>null);
    const [company,title,description,url,expires] = ["company","title","description","url","expires"].map(k =>
      typeof data?.[k] === "string" ? data[k].trim() : "");
    if (!company || !title || !description || !url || company.length>80 || title.length>100 ||
        description.length>400 || url.length>2048 || !url.startsWith("https://") ||
        !studentListingAllowed({company,title,description,externalUrl:url}) ||
        !(Date.parse(expires)>Date.now())) return fail("Enter a business name, title, description, direct HTTPS link and future deadline.");
    const result = await queryDb(`INSERT INTO public.business_ads(owner_id,company,title,description,url,expires_at)
      VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`,
      [actor.id,company,title,description,url,new Date(expires).toISOString()]);
    if (!result.rowCount) return fail("This campaign already exists.",409);
    return NextResponse.json({success:true},{status:201});
  } catch { return unavailable(); }
}

export async function PATCH(req:NextRequest) {
  try {
    const {id,status} = await req.json().catch(()=>null) || {};
    const withdraw = status === "withdrawn";
    const actor = await workspace(withdraw ? "business" : "admin");
    if (!actor) return fail("Access denied",403);
    if (!["approved","declined","withdrawn"].includes(status) ||
        typeof id !== "string" || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return fail("Invalid decision");
    const result = await queryDb(withdraw ?
      "UPDATE public.business_ads SET status=$3 WHERE id=$1 AND owner_id=$2 AND status IN ('approved','pending')" :
      `UPDATE public.business_ads SET status=$3, reviewer_id=$2, reviewed_at=now()
       WHERE id=$1 AND owner_id<>$2 AND expires_at>now() AND (status='pending' OR (status='approved' AND $3='declined'))`,
      [id,actor.id,status]);
    return result.rowCount ? NextResponse.json({success:true}) : fail("Campaign unavailable or already changed.",409);
  } catch { return unavailable(); }
}

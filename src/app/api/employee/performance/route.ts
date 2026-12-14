import { workspace } from "@/lib/auth/workspace";
import { queryDb } from "@/lib/db-server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const actor = await workspace("staff");
    if (!actor) return NextResponse.json({error:"Staff only"},{status:403});
    const [reviews, attendance] = await Promise.all([
      queryDb("SELECT id, review_period, overall_rating, strengths, improvements FROM public.employee_performance_reviews WHERE employee_id=$1 AND status='FINALIZED' ORDER BY created_at DESC LIMIT 10",[actor.id]),
      queryDb("SELECT count(*) AS days FROM public.employee_attendance_records WHERE user_id=$1 AND work_date BETWEEN current_date-29 AND current_date AND status IN ('PRESENT','HALF_DAY')",[actor.id])
    ]);
    return NextResponse.json({reviews:reviews.rows,days:attendance.rows[0].days},{headers:{"Cache-Control":"private,no-store"}});
  } catch { return NextResponse.json({error:"Reviews unavailable"},{status:503}); }
}

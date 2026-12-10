import { NextRequest, NextResponse } from "next/server";
import { resolveAuthenticatedUser } from "@/lib/auth/server-auth";
async function resolveSessionUserId(req: NextRequest) { return (await resolveAuthenticatedUser(req))?.userId || null; }
import { queryDb } from "@/lib/db-server";
import { visualCourses } from "@/lib/learn/visual-courses";

export async function POST(request: NextRequest) {
  const userId = await resolveSessionUserId(request);
  if (!userId) return NextResponse.json({ error: "Sign in to save your lab." }, { status: 401 });

  const attempt = await request.json().catch(() => null);
  if (typeof attempt?.topic !== "string" || !Object.hasOwn(visualCourses, attempt.topic)) {
    return NextResponse.json({ error: "Visual lab not found." }, { status: 404 });
  }
  const course = visualCourses[attempt.topic as keyof typeof visualCourses];
  if (!Array.isArray(attempt.sequence) || attempt.sequence.length !== course.steps.length ||
      !course.steps.every((_, index) => attempt.sequence[index] === index) || attempt.choice !== 0) {
    return NextResponse.json({ error: "Finish the sequence and quiz first." }, { status: 422 });
  }

  try {
    await queryDb(
      `INSERT INTO public.edlearn_progress (user_id, course_slug, completed_lessons)
       VALUES ($1, $2, ARRAY['complete']::text[])
       ON CONFLICT (user_id, course_slug) DO NOTHING`,
      [userId, "visual/" + attempt.topic]
    );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Completion could not be saved. Try again." }, { status: 503 });
  }
}

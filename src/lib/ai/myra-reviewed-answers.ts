import { createClient } from "@/lib/supabase/server";

export async function findReviewedMyraAnswer(question: string): Promise<string | null> {
  const key = question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!key || key.length > 140) return null;

  try {
    const { data, error } = await createClient().from("myra_reviewed_answers")
      .select("answer").eq("question_key", key)
      .abortSignal(AbortSignal.timeout(1200)).maybeSingle();
    return error ? null : data?.answer ?? null;
  } catch {
    return null;
  }
}

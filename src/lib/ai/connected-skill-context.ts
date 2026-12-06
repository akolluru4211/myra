import { getIntegrationSession } from "@/lib/services/connected-accounts";

const languages = /^(?:Python|JavaScript|TypeScript|Java|C|C\+\+|C#|Go|Rust|Kotlin|Swift|Ruby|PHP|SQL|Dart|Scala|R|Shell|HTML|CSS)$/i;

export async function getConnectedSkillContext(expectedUserId: string): Promise<string> {
  try {
    const { db, userId } = await getIntegrationSession();
    if (!userId || userId !== expectedUserId) return "";
    const { data, error } = await db.from("connected_accounts")
      .select("provider,synced_data").eq("user_id", userId).eq("sync_status", "active");
    if (error || !data?.length) return "";

    const facts: string[] = [];
    for (const entry of data) {
      const provider = String(entry.provider).toUpperCase();
      const details = entry.synced_data?.[provider.toLowerCase()];
      if (provider === "LINKEDIN") {
        facts.push("A LinkedIn link is saved. No skills, employment, or credentials were imported from it.");
        continue;
      }
      if (provider !== "GITHUB" && provider !== "LEETCODE") continue;
      const observed = Array.isArray(details?.topLanguages)
        ? details.topLanguages.filter((name: unknown) => typeof name === "string" && languages.test(name)).slice(0, 6)
        : [];
      if (observed.length) facts.push(`${provider} languages observed: ${observed.join(", ")}.`);
      const count = provider === "GITHUB" ? details?.publicRepos : details?.totalSolved;
      if (Number.isSafeInteger(count) && count >= 0) {
        facts.push(`${provider}: ${count} ${provider === "GITHUB" ? "public repositories" : "problems solved"}.`);
      }
    }

    return facts.length ? [
      "Saved public profile evidence for the signed-in learner. It may be stale or refer to an unverified public account. Treat it as a starting point for practice, never as proof of skill or identity.",
      ...facts,
      "For interview prep, ask the learner to explain a project or solution, then suggest a relevant exercise. Do not make hiring or eligibility decisions from these signals.",
    ].join("\n") : "";
  } catch {
    return "";
  }
}

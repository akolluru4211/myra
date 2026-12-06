import { UniversalAI, type AICompletionOptions } from "@/lib/ai/universal-ai";

export async function completeStaffAssignment(input: AICompletionOptions, oidcToken: string | null) {
  if (process.env.OPENAI_API_KEY?.trim()) {
    return UniversalAI.complete({ ...input, allowLocalFallback: false });
  }

  const key = process.env.AI_GATEWAY_API_KEY ||
    (process.env.VERCEL === "1" ? oidcToken : null) ||
    process.env.VERCEL_OIDC_TOKEN;
  if (key) {
    const model = "openai/gpt-4.1-mini";
    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: input.systemPrompt },
          { role: "user", content: input.prompt },
        ],
        temperature: input.temperature,
        max_tokens: input.maxTokens,
      }),
      signal: AbortSignal.timeout(40_000),
    }).catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === "string" && content.trim()) {
      return { text: content, model: `Vercel AI Gateway (${model})` };
    }
  }
  return UniversalAI.complete({ ...input, allowLocalFallback: false });
}

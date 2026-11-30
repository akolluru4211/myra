if (process.env.VERCEL_ENV === "production") {
  const key = process.env.OPENAI_API_KEY?.trim();
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  if (!key) {
    console.error("OpenAI smoke check: missing production key");
    process.exit(1);
  }
  fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model, max_tokens: 350, temperature: 0.35,
      messages: [
        { role: "system", content: "You are EdWorld Co.'s AI Social Media Manager. Draft an announcement for human review. Use only supplied facts." },
        { role: "user", content: "Draft one sentence inviting students to an EdWorld coding workshop on Friday." }
      ],
    }),
    signal: AbortSignal.timeout(30000),
  }).then(async response => {
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      const code = data?.error?.code;
      console.error("OpenAI staff draft smoke check:", response.status,
        typeof code === "string" && /^[a-z0-9_]+$/.test(code) ? code : "");
      process.exitCode = 1;
      return;
    }
    const data = await response.json();
    if (!data.choices?.[0]?.message?.content?.trim()) throw new Error("No draft returned");
    console.log("OpenAI staff draft smoke check: passed");
  }).catch(() => {
    console.error("OpenAI staff draft smoke check: request failed");
    process.exitCode = 1;
  });
}

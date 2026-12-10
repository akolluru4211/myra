export async function runInSandbox(params: { language: string; sourceCode: string; stdin?: string }) {
  const pistonUrl = process.env.PISTON_API_URL?.trim();
  const judge0Url = process.env.JUDGE0_API_URL?.trim();

  if (pistonUrl) {
    const langMap: Record<string, { language: string; version: string }> = {
      python: { language: "python", version: "3.10.0" },
      javascript: { language: "javascript", version: "18.15.0" },
      typescript: { language: "typescript", version: "5.0.3" },
      java: { language: "java", version: "15.0.2" },
      c: { language: "c", version: "10.2.0" },
      cpp: { language: "c++", version: "10.2.0" },
      sql: { language: "sqlite3", version: "3.36.0" },
    };
    const cfg = langMap[params.language] || { language: params.language, version: "*" };
    const start = Date.now();
    const res = await fetch(`${pistonUrl.replace(/\/$/, "")}/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: cfg.language,
        version: cfg.version,
        files: [{ content: params.sourceCode }],
        stdin: params.stdin || "",
        run_timeout: 5000,
        compile_timeout: 10000,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Sandbox returned HTTP ${res.status}`);
    const data = await res.json();
    return {
      stdout: data.run?.stdout || "",
      stderr: data.run?.stderr || data.compile?.stderr || "",
      exitCode: data.run?.code ?? 0,
      executionTimeMs: Date.now() - start,
    };
  }

  if (judge0Url) {
    const judgeLangIds: Record<string, number> = {
      c: 50, cpp: 54, java: 62, javascript: 63, python: 71, typescript: 74, sql: 82,
    };
    const start = Date.now();
    const res = await fetch(`${judge0Url.replace(/\/$/, "")}/submissions?base64_encoded=false&wait=true`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.JUDGE0_API_KEY ? { "X-RapidAPI-Key": process.env.JUDGE0_API_KEY } : {}),
      },
      body: JSON.stringify({
        language_id: judgeLangIds[params.language] || 71,
        source_code: params.sourceCode,
        stdin: params.stdin || "",
        cpu_time_limit: 5,
        memory_limit: 128000,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Judge0 returned HTTP ${res.status}`);
    const data = await res.json();
    return {
      stdout: data.stdout || "",
      stderr: data.stderr || data.compile_output || "",
      exitCode: data.status?.id === 3 ? 0 : 1,
      executionTimeMs: data.time ? Math.round(Number(data.time) * 1000) : Date.now() - start,
    };
  }

  return null;
}

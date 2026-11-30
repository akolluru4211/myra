const { readFileSync } = require("node:fs");
const { Client } = require("pg");

async function migrate() {
  if (process.env.VERCEL_ENV !== "production") return;
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) throw new Error("Production database connection is missing");
  const url = new URL(connectionString);
  const supabaseHost = /(?:\.pooler\.supabase\.com|\.supabase\.co)$/i.test(url.hostname);
  if (supabaseHost) {
    for (const name of ["sslmode", "sslcert", "sslkey", "sslrootcert"]) url.searchParams.delete(name);
  }
  const client = new Client({
    connectionString: url.toString(),
    ssl: supabaseHost ? {
      ca: readFileSync("certs/supabase-prod-ca-2021.crt", "utf8"),
      rejectUnauthorized: true,
    } : { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '20s'");
    await client.query("SELECT pg_advisory_xact_lock(20261130, 1)");
    const { rows } = await client.query("SELECT to_regclass('public.ai_staff_runs') AS table_name");
    if (!rows[0].table_name) {
      const schema = readFileSync("supabase/migrations/20261130000001_ai_staff_runs.sql", "utf8");
      await client.query(schema);
    }
    await client.query("COMMIT");
    console.log("AI Staff database schema ready");
    if (!rows[0].table_name && process.env.VERCEL_OIDC_TOKEN) {
      try {
        const result = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.VERCEL_OIDC_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: "openai/gpt-4.1-mini", messages: [{ role: "user", content: "Reply with OK." }], max_tokens: 8 }),
          signal: AbortSignal.timeout(12000),
        });
        const response = result.ok ? await result.json() : null;
        console.log("AI Staff Gateway smoke check:", response?.choices?.[0]?.message?.content ? "passed" : `HTTP ${result.status}`);
      } catch {
        console.log("AI Staff Gateway smoke check: unavailable");
      }
    }
  } finally {
    await client.end();
  }
}

migrate().catch(error => {
  console.error("AI Staff database setup failed. Error code:", error.code || error.name);
  process.exitCode = 1;
});

const { readFileSync } = require("node:fs");
const { Client } = require("pg");

async function migrate() {
  if (process.env.VERCEL_ENV !== "production") return;
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) throw new Error("Production database connection is missing");
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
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
  } finally {
    await client.end();
  }
}

migrate().catch(error => {
  console.error("AI Staff database setup failed. Error code:", error.code || error.name);
  process.exitCode = 1;
});

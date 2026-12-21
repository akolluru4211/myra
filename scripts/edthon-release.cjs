const { Client } = require("pg");
const fs = require("node:fs");

async function migrate() {
  if (process.env.VERCEL_ENV !== "production") return;
  const url = new URL(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  if (!/(\.pooler\.supabase\.com|\.supabase\.co)$/.test(url.hostname)) throw Error("Unexpected database host");
  for (const key of ["sslmode","sslcert","sslkey","sslrootcert"]) url.searchParams.delete(key);
  const db = new Client({ connectionString:url.href, connectionTimeoutMillis:15000,
    ssl:{ca:fs.readFileSync("certs/supabase-prod-ca-2021.crt","utf8"),rejectUnauthorized:true} });
  await db.connect();
  try {
    await db.query("begin");
    await db.query("set local lock_timeout='5s'");
    const event = "2e42bff1-4563-44de-859b-5ab001232027";
    const read = async () => (await db.query("select price_paise,team_size,is_visible from public.edthon_events where id=$1 and event_date='2027-01-23' for update",[event])).rows[0];
    const before = await read();
    if (!before?.is_visible || before.team_size!==4 || ![0,4900].includes(before.price_paise)) throw Error("Unexpected event state");
    const history = (await db.query("select to_regclass('supabase_migrations.schema_migrations') as relation")).rows[0].relation;
    for (const file of ["20261221000001_edthon_january_fee","20261221000002_edthon_pdf"]) {
      const version = file.slice(0,14);
      if (history && (await db.query("select version from supabase_migrations.schema_migrations where version=$1",[version])).rowCount) continue;
      const sql = fs.readFileSync("supabase/migrations/"+file+".sql","utf8");
      await db.query(sql);
      if (history) await db.query("insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",[version,file.slice(15),[sql]]);
    }
    const constraint = await db.query("select pg_get_constraintdef(oid) as rule from pg_constraint where conrelid='public.edthon_entries'::regclass and conname='edthon_entries_deck_type_check'");
    if ((await read()).price_paise!==4900 || !constraint.rows[0]?.rule.includes("'pdf'")) throw Error("Migration validation failed");
    await db.query("commit");
    console.log("EdThon confirmed 4900 paise and PDF support");
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally { await db.end(); }
}
migrate().catch(error=>{ console.error("EdThon migration failed",error.code || error.name); process.exitCode=1; });

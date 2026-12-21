// Opt-in for a single production build. Do not pull production secrets locally.
const {Client}=require("pg");
const {readFileSync}=require("node:fs");

async function run(){
  if(process.env.VERCEL_ENV!=="production" || process.env.APPLY_EDTHON_ACCESS!=="1") return;
  const url=new URL(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  if(!/\.(pooler\.supabase\.com|supabase\.co)$/.test(url.hostname)) throw Error("Unexpected host");
  for(const key of ["sslmode","sslcert","sslkey","sslrootcert"])url.searchParams.delete(key);
  const client=new Client({connectionString:url.toString(),connectionTimeoutMillis:15000,
    ssl:{ca:readFileSync("certs/supabase-prod-ca-2021.crt","utf8"),rejectUnauthorized:true}});
  await client.connect();
  try{
    await client.query("begin");
    await client.query("set local lock_timeout='5s'");
    for(const file of ["20261221000003_edthon_problem","20261221000004_event_viewers"]){
      await client.query(readFileSync("supabase/migrations/"+file+".sql","utf8"));
    }
    await client.query("select problem_id from public.edthon_entries limit 0");
    await client.query("select session_digest from edworld_private.event_viewers limit 0");
    await client.query("commit");
    console.log("EdThon problem and event viewer migrations verified");
  } finally {await client.end();}
}
run().catch(error=>{console.error("EdThon migration failed",error.code||error.name);process.exitCode=1});

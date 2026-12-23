// Opt-in for a single production build. Do not pull production secrets locally.
const {Client}=require("pg");
const {readFileSync}=require("node:fs");

async function run(){
  const contacts=process.env.APPLY_EDTHON_CONTACT==="1";
  if(process.env.VERCEL_ENV!=="production" || (!contacts && process.env.APPLY_EDTHON_ACCESS!=="1")) return;
  const url=new URL(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  if(!/\.(pooler\.supabase\.com|supabase\.co)$/.test(url.hostname)) throw Error("Unexpected host");
  for(const key of ["sslmode","sslcert","sslkey","sslrootcert"])url.searchParams.delete(key);
  const client=new Client({connectionString:url.toString(),connectionTimeoutMillis:15000,
    ssl:{ca:readFileSync("certs/supabase-prod-ca-2021.crt","utf8"),rejectUnauthorized:true}});
  await client.connect();
  try{
    await client.query("begin");
    await client.query("set local lock_timeout='5s'");
    if(contacts){
      await client.query(readFileSync("supabase/migrations/20261223000001_edthon_contact_details.sql","utf8"));
      await client.query("select phone,area from public.edthon_members limit 0");
      await client.query("commit");
      console.log("EdThon contact fields migration applied and verified");
      return;
    }
    for(const file of ["20261221000003_edthon_problem","20261221000004_event_viewers","20261221000005_event_viewer_cleanup"]){
      await client.query(readFileSync("supabase/migrations/"+file+".sql","utf8"));
    }
    await client.query("select problem_id from public.edthon_entries limit 0");
    await client.query("select session_digest from edworld_private.event_viewers limit 0");
    const remaining=await client.query("select 1 from edworld_private.event_viewers where email='access-447164aa-7@edworld.test'");
    if(remaining.rowCount) throw Error("QA login is still present");
    const report=await client.query("select title from edworld_private.employee_event_counts");
    if(report.rows.some(row=>row.title==="Internal QA · ₹1 registration check")) throw Error("QA event still visible");
    await client.query("commit");
    console.log("QA login absent. Employee event report verified:",report.rowCount,"visible events");
    console.log("EdThon problem and event viewer migrations verified");
  } finally {await client.end();}
}
run().catch(error=>{console.error("EdThon migration failed",error.code||error.name);process.exitCode=1});

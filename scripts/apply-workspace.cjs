// Explicit release step only. Never called by a page, API, or regular build.
const {Client}=require("pg");
const fs=require("node:fs");
const migration=name=>fs.readFileSync("supabase/migrations/"+name+".sql","utf8").replace(/^\uFEFF/,"");
async function apply(){
 const url=new URL(process.env.POSTGRES_URL || process.env.DATABASE_URL);
 for(const key of ["sslmode","sslcert","sslkey","sslrootcert"])url.searchParams.delete(key);
 const db=new Client({connectionString:url.href,ssl:{rejectUnauthorized:true,ca:fs.readFileSync("certs/supabase-prod-ca-2021.crt","utf8")},connectionTimeoutMillis:15000});
 await db.connect();
 try {
  await db.query("BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='25s'");
  await db.query("SELECT pg_advisory_xact_lock(2026121400)");
  const staff=migration("20260922000000_phase36_internal_workspace_rbac_and_audit");
  for(const table of ["hr_documents","employee_attendance_records","employee_performance_reviews"]){
   if(!(await db.query("SELECT to_regclass($1) AS rel",["public."+table])).rows[0].rel){
    const start=staff.indexOf("CREATE TABLE IF NOT EXISTS public."+table+" (");
    if(start<0)throw Error("Missing staff schema");
    await db.query(staff.slice(start,staff.indexOf(");",start)+2));
    await db.query("ALTER TABLE public."+table+" ENABLE ROW LEVEL SECURITY; REVOKE ALL ON public."+table+" FROM PUBLIC,anon,authenticated");
   }
  }
  for(const name of ["20261214000001_business_ads","20261214000002_support_queue","20261214000003_staff_operations"]){
   await db.query(migration(name));
  }
  await db.query("SELECT owner_id,reviewer_id,status FROM public.business_ads LIMIT 0");
  await db.query("SELECT assigned_to,resolution_notes,destination_email,updated_at FROM public.support_inquiries LIMIT 0");
  await db.query("SELECT employee_id,base,allowances,deductions FROM public.staff_payroll LIMIT 0");
  const tables=["business_ads","support_inquiries","staff_ticket_history","staff_entries","staff_payroll","staff_assignments"];
  const result=await db.query("SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY($1) AND relrowsecurity AND NOT has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE')",[tables]);
  if(result.rowCount!==tables.length)throw Error("Table access check failed");
  const missing=await db.query("SELECT t FROM unnest($1::text[]) t WHERE to_regclass('public.'||t) IS NULL",[['events','user_saved_events','user_reports','interview_experiences','profiles','users']]);
  console.log("Workspace dependency check",missing.rows.map(r=>r.t));
  await db.query("COMMIT");
  console.log("Workspace migrations committed, six restricted tables verified");
 }catch(err){await db.query("ROLLBACK");throw err}
 finally{await db.end()}
}
apply().catch(err=>{console.error("Workspace migration failed",err.code,err.message.replace(/postgres(?:ql)?:\/\/\S+/g,"[database]").slice(0,160));process.exitCode=1});


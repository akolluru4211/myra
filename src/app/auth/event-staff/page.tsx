import { cookies,headers } from "next/headers";
import { redirect } from "next/navigation";
import { authenticateViewer,digest,isViewer,viewerCookie,viewerPath } from "@/lib/event-viewer";
import { queryDb } from "@/lib/db-server";
import { rateLimit } from "@/lib/rate-limiter";
import { directoryFilter } from "@/lib/directory-filter";

export const dynamic="force-dynamic";

async function login(form:FormData){
  "use server";
  const email=String(form.get("email")).trim().toLowerCase();
  const password=String(form.get("password")??"");
  const ip=headers().get("x-real-ip") || "unknown";
  if(email.length>254 || password.length>128 || !rateLimit("event-view:"+ip,{limit:20,windowMs:60000}).allowed)
    redirect(viewerPath+"?error=1");
  const token=await authenticateViewer(email,password);
  if (!token) redirect(viewerPath+"?error=1");
  cookies().set(viewerCookie,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:viewerPath,maxAge:28800});
  redirect(viewerPath);
}

async function logout(){
  "use server";
  const token=cookies().get(viewerCookie)?.value;
  if(token) await queryDb("update edworld_private.event_viewers set session_digest=null,expires_at=null where session_digest=$1",[digest(token)]);
  cookies().set(viewerCookie,"",{path:viewerPath,maxAge:0});
  redirect(viewerPath);
}

export default async function EmployeeView({searchParams}:{searchParams:{error?:string}}){
  if(!await isViewer()) return <main className="mx-auto max-w-md space-y-5 px-5 py-12">
    <h1 className="text-2xl font-bold">EdThon employee sign-in</h1>
    {searchParams.error && <p role="alert">Sign-in failed. Check your details or try again in 15 minutes.</p>}
    <form action={login} className="grid gap-4">
      <label>Work email<input className="block w-full rounded border p-3" required type="email" name="email" autoComplete="username"/></label>
      <label>Password<input className="block w-full rounded border p-3" required type="password" name="password" autoComplete="current-password"/></label>
      <button className="rounded bg-amber-300 p-3 text-black">Sign in</button>
    </form>
  </main>;
  const {rows:[total]}=await queryDb(`select count(*) as users from public.users u
    full join public.profiles p on p.id=u.id full join auth.users au on au.id=coalesce(u.id,p.id)
    where ${directoryFilter}`);
  const {rows}=await queryDb(`select e.title,e.event_date::text as date,
    count(r.id) as teams,count(r.id) filter(where r.project_url is not null) as projects,
    coalesce(sum(greatest(1, (select count(*) from public.edthon_members m where m.entry_id=r.id and m.verified_at is not null)))
      filter(where r.id is not null),0) as participants
    from public.edthon_events e left join public.edthon_entries r on e.id=r.event_id
      and r.registered_at is not null and r.refunded_at is null
    group by e.id order by e.event_date desc`);
  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-10">
    <form action={logout} className="flex justify-between"><h1 className="text-2xl font-bold">EdThon</h1><button className="underline">Sign out</button></form>
    <p>Registered users <strong className="text-2xl">{total.users}</strong></p>
    {!rows.length && <p>No events yet.</p>}
    {rows.map((event,i)=><section key={i} className="space-y-2 border-t py-4">
      <h2 className="text-xl font-semibold">{event.title}</h2>
      <p>{event.date}</p>
      <p>{event.teams} teams · {event.participants} participants · {event.projects} projects</p>
    </section>)}
  </main>;
}

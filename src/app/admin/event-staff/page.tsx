import { redirect } from "next/navigation";
import { workspace } from "@/lib/auth/workspace";
import { queryDb } from "@/lib/db-server";
import { passwordHash,viewerPath } from "@/lib/event-viewer";
import Link from "next/link";

const path="/admin/event-staff";
async function authorize(){
  const admin=await workspace("admin");
  if (!admin) redirect("/auth/admin-login");
  return admin;
}

async function create(form:FormData){
  "use server";
  const admin=await authorize();
  const email=String(form.get("email")).trim().toLowerCase();
  const password=String(form.get("password")??"");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 ||
      password.trim().length<14 || password.length>128) redirect(path+"?status=invalid");
  const result=await queryDb(`insert into edworld_private.event_viewers(email,password_hash,created_by)
    select $1,$2,$3 where not exists(select 1 from auth.users where lower(email)=$1)
    on conflict(email) do nothing`,[email,await passwordHash(password),admin.id]);
  redirect(path+(result.rowCount?"?status=created":"?status=taken"));
}

async function disable(form:FormData){
  "use server";
  await authorize();
  await queryDb("update edworld_private.event_viewers set disabled=true,session_digest=null,expires_at=null where email=$1",[String(form.get("email"))]);
  redirect(path+"?status=disabled");
}

const messages=new Map([["invalid","Enter a valid email and a password of 14 to 128 characters."],["taken","That address already has an account."],["created","Employee access created. Share the sign-in link and password privately."],["disabled","Access revoked."]]);

export default async function EventStaff({searchParams}:{searchParams:{status?:string}}){
  await authorize();
  const {rows}=await queryDb("select email from edworld_private.event_viewers where not disabled order by email");
  return <main className="mx-auto max-w-2xl space-y-5 p-5">
    <Link href="/admin/users">← Users</Link>
    <h1 className="text-2xl font-bold">EdThon employees</h1>
    <p>Read-only access to EdThon statistics and the user count. Use an existing work email as the login. This does not create a mailbox.</p>
    <Link className="block underline" href={viewerPath}>Employee sign-in</Link>
    <p role="status">{messages.get(searchParams.status??"")}</p>
    <form action={create} className="grid gap-4">
      <label>Work email<input required className="block w-full rounded border p-3" type="email" name="email" maxLength={254} autoComplete="off"/></label>
      <label>Password · 14–128 characters<input required className="block w-full rounded border p-3" type="password" name="password" minLength={14} maxLength={128} autoComplete="new-password"/></label>
      <button className="rounded bg-amber-300 p-3 text-black">Create employee login</button>
    </form>
    <h2 className="font-bold">Active logins</h2>
    {!rows.length && <p>No employees yet.</p>}
    {rows.map(({email})=><form key={email} action={disable} className="flex flex-wrap items-center justify-between gap-3 border-t py-3">
      <span className="break-all">{email}</span><button name="email" value={email} className="underline">Revoke access</button>
    </form>)}
  </main>;
}

import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { queryDb } from "@/lib/db-server";

export const viewerCookie = "edworld_event_viewer";
export const viewerPath = "/auth/event-staff";
export const digest = (value:string) => createHash("sha256").update(value).digest("hex");

function derive(password:string, salt:string) {
  return new Promise<Buffer>((resolve,reject) =>
    scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024},
      (error,key)=>error?reject(error):resolve(key)));
}

export async function passwordHash(password:string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password,salt)).toString("hex");
}

export async function authenticateViewer(email:string,password:string) {
  // Reserve an attempt before checking the password, across all server instances.
  const {rows:[account]} = await queryDb(`
    update edworld_private.event_viewers
    set failures=case when window_start < now()-interval '15 minutes' then 1 else failures+1 end,
        window_start=case when window_start < now()-interval '15 minutes' then now() else window_start end
    where email=$1 and not disabled and (failures<5 or window_start < now()-interval '15 minutes')
    returning password_hash`,[email]);
  if (!account) return null;
  const [salt,hash]=account.password_hash.split(":");
  if (!timingSafeEqual(await derive(password,salt),Buffer.from(hash,"hex"))) return null;
  const token=randomBytes(32).toString("hex");
  const saved=await queryDb(`update edworld_private.event_viewers set failures=0,
    session_digest=$2, expires_at=now()+interval '8 hours'
    where email=$1 and not disabled and password_hash=$3`,[email,digest(token),account.password_hash]);
  return saved.rowCount ? token : null;
}

export async function isViewer() {
  const token=cookies().get(viewerCookie)?.value;
  if (!token) return false;
  const {rowCount}=await queryDb(`select 1 from edworld_private.event_viewers
    where session_digest=$1 and not disabled and expires_at>now()`,[digest(token)]);
  return rowCount===1;
}

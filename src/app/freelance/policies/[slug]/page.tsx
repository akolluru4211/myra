import Link from "next/link";
import { getDbPool } from "@/lib/db-server";
import { notFound } from "next/navigation";
export const dynamic="force-dynamic";
export default async function PolicyPage({params}:{params:{slug:string}}) {
  if(!["privacy","terms","cancellation","refund","acceptable-use"].includes(params.slug)) notFound();
  let policy:{title:string;body:string}|undefined;
  try { policy=(await getDbPool().query("select title,body from public.freelance_policies where slug=$1",[params.slug])).rows[0]; }
  catch { return <main className="fr-auth"><p>Policies are temporarily unavailable.</p><Link href="/freelance">Back to Freelance</Link></main>; }
  if(!policy) notFound();
  return <main className="fr-auth"><article className="fr-authbox"><Link className="fr-link" href="/freelance">Back to Freelance</Link>
    <h1>{policy.title}</h1><p style={{whiteSpace:"pre-wrap"}}>{policy.body}</p></article></main>;
}

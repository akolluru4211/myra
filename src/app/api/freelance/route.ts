import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db-server";

import { identity, sameOrigin, jsonError, fail, str, uuid, integer, httpsUrl, transaction, projectForUpdate, participant } from "@/lib/freelance/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const reply = (data: unknown) => NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });

export async function GET() {
  try {
    const user = await identity();
    const db = getDbPool();
    const [profile, categories, settings, projects, policies] = await Promise.all([
      db.query("select * from public.freelance_profiles where user_id=$1", [user.id]),
      db.query("select * from public.freelance_categories where active order by label"),
      db.query("select fee_bps from public.freelance_settings where singleton"),
      db.query(`select p.*, c.label category, cp.display_name client_name, fp.display_name freelancer_name,
        exists(select 1 from public.freelance_applications a where a.project_id=p.id and a.user_id=$1) applied
        from public.freelance_projects p join public.freelance_categories c on c.id=p.category_id
        left join public.freelance_profiles cp on cp.user_id=p.client_id
        left join public.freelance_profiles fp on fp.user_id=p.freelancer_id
        where $2 or p.client_id=$1 or p.freelancer_id=$1 or p.mentor_id=$1
          or exists(select 1 from public.freelance_applications a where a.project_id=p.id and a.user_id=$1)
          or (p.approved_listing and p.status in ('under review'))
        order by p.created_at desc`, [user.id, user.admin]),
      db.query("select * from public.freelance_policies order by slug")
    ]);
    // Listings expose only the brief. Participant IDs, workspace and payment details stay private.
    const visible = projects.rows.filter(p=>participant(p,user) || p.applied || p.approved_listing).map(p => participant(p, user) ? { ...p, workspace: true } : {
      id:p.id, title:p.title, description:p.listing_summary, category:p.category, budget_paise:p.budget_paise,
      fee_bps:p.fee_bps, deadline:p.deadline, status:p.status, approved_listing:p.approved_listing, applied:p.applied,
      workspace:false
    });
    const ids = projects.rows.filter(p => participant(p,user)).map(p => p.id);
    const [events, files, applications, reviews, support, profiles, orders] = await Promise.all([
      db.query("select * from public.freelance_events where project_id=any($1::uuid[]) order by created_at", [ids]),
      db.query("select id,project_id,filename,content_type from public.freelance_files where project_id=any($1::uuid[])", [ids]),
      db.query(`select a.*,p.display_name from public.freelance_applications a left join public.freelance_profiles p on p.user_id=a.user_id
        where a.project_id=any($1::uuid[]) and $2`, [ids,user.admin]),
      db.query("select * from public.freelance_reviews where project_id=any($1::uuid[])", [ids]),
      db.query("select * from public.freelance_support where $2 or user_id=$1 order by created_at desc", [user.id,user.admin]),
      user.admin ? db.query("select user_id,display_name,intro,skills,mentor_status,mentor_experience,adult_attested_at,availability from public.freelance_profiles order by updated_at desc") : Promise.resolve({rows:[]}),
      db.query("select project_id,order_id,status,amount_paise from public.freelance_orders where project_id=any($1::uuid[])",[ids])
    ]);
    const paymentMode=process.env.FREELANCE_RAZORPAY_MODE || "test";
    const paymentConfigured=["test","live"].includes(paymentMode) && (process.env.VERCEL_ENV!=="production" || paymentMode==="live") &&
      !!process.env.RAZORPAY_KEY_ID?.startsWith("rzp_"+paymentMode+"_") &&
      !!process.env.RAZORPAY_KEY_SECRET && !!(process.env.FREELANCE_RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET);
    return reply({ user, paymentMode, paymentConfigured, profile:profile.rows[0] || null, categories:categories.rows, feeBps:settings.rows[0]?.fee_bps || 0,
      projects:visible, policies:policies.rows, events:events.rows, files:files.rows, applications:applications.rows,
      reviews:reviews.rows, support:support.rows, profiles:profiles.rows, orders:orders.rows });
  } catch (e) { return jsonError(e); }
}

export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const user = await identity();
    if (Number(req.headers.get("content-length") || 0) > 30000) fail(413,"Request is too large.");
    const body = await req.json().catch(() => fail(400,"Invalid request."));
    if (!body || typeof body !== "object" || Array.isArray(body)) fail(400,"Invalid request.");
    const action = str(body.action, "action", 40);
    const result = await transaction(async db => {
      const execute=async()=>{
      if (action === "profile") {
        if(user.minor && body.adult===true) fail(403,"Freelance work is available to adults aged 18 or older. You can still request appropriate tutoring or feedback.");
        const name = str(body.name,"name",100);
        const intro = str(body.intro,"introduction",1000,0);
        const skills = Array.isArray(body.skills) ? body.skills.slice(0,20).map((s:unknown)=>str(s,"skill",60)) : [];
        const availability = str(body.availability || "unavailable","availability",30);
        if (!["available","limited","unavailable"].includes(availability)) fail(400,"Invalid availability.");
        await db.query(`insert into public.freelance_profiles(user_id,display_name,intro,skills,portfolio_url,availability,business_name,contact_email,adult_attested_at,conduct_accepted_at)
          values($1,$2,$3,$4,$5,$6,$7,$8,case when $9 then now() else null end,case when $10 then now() else null end)
          on conflict(user_id) do update set display_name=excluded.display_name,intro=excluded.intro,skills=excluded.skills,
          portfolio_url=excluded.portfolio_url,availability=excluded.availability,business_name=excluded.business_name,
          contact_email=excluded.contact_email,adult_attested_at=case when excluded.adult_attested_at is null then null else coalesce(freelance_profiles.adult_attested_at,excluded.adult_attested_at) end,conduct_accepted_at=case when excluded.conduct_accepted_at is null then null else coalesce(freelance_profiles.conduct_accepted_at,excluded.conduct_accepted_at) end,updated_at=now()`,
          [user.id,name,intro,skills,httpsUrl(body.portfolio),availability,str(body.business || "","business name",120,0),user.email,body.adult === true,body.conduct === true]);
        return { ok:true };
      }
      if (action === "mentor_apply") {
        if(user.minor) fail(403,'Mentor applications require an adult account.');
        const r = await db.query("update public.freelance_profiles set mentor_status='pending',mentor_experience=$2,updated_at=now() where user_id=$1 and adult_attested_at is not null and conduct_accepted_at is not null and mentor_status in ('none','declined') returning user_id",[user.id,str(body.experience,"experience",3000,20)]);
        if (!r.rowCount) fail(409,"Save your profile first or wait for your existing application.");
        return { ok:true };
      }
      if (action === "create") {
        const profile = await db.query("select user_id from public.freelance_profiles where user_id=$1",[user.id]);
        if (!profile.rowCount) fail(400,"Complete your profile first.");
        const cat = str(body.category,"category",40);
        if (!(await db.query("select 1 from public.freelance_categories where id=$1 and active",[cat])).rowCount) fail(400,"Choose an active category.");
        const deadline = str(body.deadline,"deadline",10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || !Number.isFinite(Date.parse(deadline)) || new Date(deadline).toISOString().slice(0,10)!==deadline || deadline <= new Date().toISOString().slice(0,10)) fail(400,"Choose a future deadline.");
        const rehire=body.rehireProjectId?uuid(body.rehireProjectId):null;
        if(rehire && !(await db.query("select 1 from public.freelance_projects where id=$1 and client_id=$2 and status='completed' and freelancer_id is not null",[rehire,user.id])).rowCount) fail(403,"Choose your completed project.");
        const fee = (await db.query("select fee_bps from public.freelance_settings where singleton")).rows[0].fee_bps;
        const {rows} = await db.query(`insert into public.freelance_projects(client_id,title,description,category_id,budget_paise,fee_bps,deadline,revision_limit,deliverables,rehire_project_id,request_key)
          values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict(client_id,request_key) do update set request_key=excluded.request_key returning id`,[user.id,str(body.title,"title",120),str(body.description,"scope",6000,20),cat,integer(body.budget,"budget",100,100000000),fee,deadline,integer(body.revisions ?? 2,"revision limit",0,10),str(body.deliverables,"deliverables",4000,10),rehire,body.requestKey?uuid(body.requestKey):null]);
        return { id:rows[0].id };
      }
      if (action === "settings" || action === "category" || action === "policy" || action === "mentor_review") {
        if (!user.admin) fail(403,"Administrator access required.");
        if (action === "settings") await db.query("update public.freelance_settings set fee_bps=$1 where singleton",[integer(body.feeBps,"fee",0,10000)]);
        if (action === "category") {
          const id = str(body.id,"category ID",40);
          if (!/^[a-z0-9_-]+$/.test(id)) fail(400,"Use lowercase letters, numbers, hyphens or underscores.");
          await db.query("insert into public.freelance_categories(id,label,active) values($1,$2,$3) on conflict(id) do update set label=excluded.label,active=excluded.active",[id,str(body.label,"label",80),body.active !== false]);
        }
        if (action === "policy") {
          const slug = str(body.slug,"policy",40);
          if (!["privacy","terms","cancellation","refund","acceptable-use"].includes(slug)) fail(400,"Invalid policy.");
          await db.query("update public.freelance_policies set body=$2 where slug=$1",[slug,str(body.body,"policy text",15000,20)]);
        }
        if (action === "mentor_review") {
          if (!["approved","declined"].includes(body.status)) fail(400,"Invalid decision.");
          const r = await db.query("update public.freelance_profiles set mentor_status=$2,updated_at=now() where user_id=$1 and mentor_status='pending'",[uuid(body.userId),body.status]);
          if (!r.rowCount) fail(409,"Application is no longer pending.");
        }
        return {ok:true};
      }
      if (action === "support_status") {
        if (!user.admin) fail(403,"Administrator access required.");
        if (!["open","in review","resolved"].includes(body.status)) fail(400,"Invalid support status.");
        const updated=await db.query("update public.freelance_support set status=$2 where id=$1 returning id",[uuid(body.id),body.status]);
        if (!updated.rowCount) fail(404,"Support request not found.");
        return {ok:true};
      }
      if (action === "support") {
        if (!["support","report","dispute"].includes(body.kind)) fail(400,"Invalid request type.");
        const projectId = body.projectId ? uuid(body.projectId) : null;
        if (projectId && ! (await db.query("select 1 from public.freelance_projects where id=$1 and ($2 or client_id=$3 or freelancer_id=$3 or mentor_id=$3)",[projectId,user.admin,user.id])).rowCount) fail(403,"Project access required.");
        await db.query("insert into public.freelance_support(user_id,project_id,kind,body) values($1,$2,$3,$4)",[user.id,projectId,body.kind,str(body.body,"message",4000,10)]);
        return {ok:true};
      }
      const id = uuid(body.projectId);
      const p = await projectForUpdate(db,id);
      const client = p.client_id === user.id, worker = p.freelancer_id === user.id;
      const event = async (kind:string, text:string) => db.query("insert into public.freelance_events(project_id,author_id,kind,body) values($1,$2,$3,$4)",[id,user.id,kind,text]);
      const status = async (s:string) => db.query("update public.freelance_projects set status=$2,updated_at=now() where id=$1",[id,s]);
      if (action === "application_feedback") {
        if(client || !p.approved_listing || p.status!=="under review") fail(409,"This listing is not accepting applications.");

        const draft=str(body.message,"application draft",2000,10);
        const words=draft.split(/\s+/).length;
        const checks=[
          words>=35 ? "Your draft has room for detail." : "Add a specific example of relevant work and explain your contribution.",
          /https:\/\//i.test(draft) ? "You included a link. Check that it is accessible." : "Consider including a relevant portfolio link if you have one.",
          /\b(day|days|week|weeks|deadline|available|timeline)\b/i.test(draft) ? "Your draft mentions timing. Confirm it against the deadline." : "Mention your availability and how you would approach the deadline."
        ];
        return {checks};
      }
      if (action === "apply") {
        if(user.minor) fail(403,"Freelance work requires an adult account.");
        if (client || !p.approved_listing || p.status !== "under review") fail(409,"This listing is not accepting applications.");
        if (!(await db.query("select 1 from public.freelance_profiles where user_id=$1 and adult_attested_at is not null and conduct_accepted_at is not null and availability <> 'unavailable'",[user.id])).rowCount) fail(403,"Complete your adult eligibility and availability in your profile first.");
        await db.query("insert into public.freelance_applications(project_id,user_id,message) values($1,$2,$3) on conflict do nothing",[id,user.id,str(body.message,"application",2000,10)]);
      } else if (action === "approve") {
        if (!user.admin || !["submitted","under review"].includes(p.status)) fail(403,"Administrator review required.");
        await db.query("update public.freelance_projects set approved_listing=true,status='under review',listing_summary=$2,updated_at=now() where id=$1",[id,str(body.summary,"public listing summary",3000,20)]);
        await event("review","Listing approved for applications.");
      } else if (action === "review") {
        if (!user.admin || p.status !== "submitted") fail(403,"Administrator review required.");
        await status("under review"); await event("review","Request is under review.");
      } else if (action === "assign") {
        if (!user.admin || !p.approved_listing || p.status !== "under review") fail(403,"Administrator assignment required.");
        const workerId=uuid(body.userId);
        if (!(await db.query("select 1 from public.freelance_applications where project_id=$1 and user_id=$2",[id,workerId])).rowCount) fail(400,"Choose an applicant.");
        if (!(await db.query("select 1 from public.freelance_profiles where user_id=$1 and adult_attested_at is not null and conduct_accepted_at is not null and availability <> 'unavailable' and not exists(select 1 from public.profiles p where p.id=$1 and to_jsonb(p)->>'age_band' in ('13-15','16-18'))",[workerId])).rowCount) fail(409,"Applicant is no longer eligible or available.");
        const mentor=body.mentorId ? uuid(body.mentorId) : null;
        if (mentor && [workerId,p.client_id].includes(mentor)) fail(400,"Choose a separate mentor.");
        if (mentor && !(await db.query("select 1 from public.freelance_profiles where user_id=$1 and mentor_status='approved'",[mentor])).rowCount) fail(400,"Choose an approved mentor.");
        await db.query("update public.freelance_projects set freelancer_id=$2,mentor_id=$3,mentor_scope=$4,status='assigned',updated_at=now() where id=$1",[id,workerId,mentor,mentor?str(body.mentorScope,"mentor review scope",2000,10):null]);
        await event("assignment","Freelancer assigned.");
      } else if (action === "start") {
        if (!worker || p.status !== "assigned" || p.client_payment !== "paid") fail(403,"Assignment and verified payment are required.");
        await status("in progress"); await event("start","Work started.");
      } else if (action === "comment") {
        if (!participant(p,user)) fail(403,"Project access required.");
        await event("comment",str(body.body,"comment",4000));
      } else if (action === "mentor_comment") {
        if (p.mentor_id !== user.id || !["in progress","delivered","revision requested"].includes(p.status)) fail(403,"Assigned mentor access required.");
        await event("mentor review","Strengths: "+str(body.strengths,"strengths",1200,5)+" | Improvements: "+str(body.improvements,"improvements",1200,5)+" | Next step: "+str(body.nextStep,"next step",1200,5));
      } else if (action === "deliver") {
        if (!worker || !["in progress","revision requested"].includes(p.status)) fail(403,"Only the assigned freelancer can deliver active work.");
        if (!(await db.query("select 1 from public.freelance_files where project_id=$1 and uploader_id=$2 and created_at >= coalesce((select max(created_at) from public.freelance_events where project_id=$1 and kind=\'revision\'), \'-infinity\'::timestamptz)",[id,user.id])).rowCount) fail(400,"Upload a submission file first.");
        await event("delivery",str(body.body,"delivery notes",4000,10)); await status("delivered");
      } else if (action === "revision") {
        if (!client || p.status !== "delivered" || p.revisions_used >= p.revision_limit) fail(409,"Revision limit reached or delivery unavailable.");
        await db.query("update public.freelance_projects set revisions_used=revisions_used+1 where id=$1",[id]);
        await event("revision",str(body.body,"revision request",4000,10)); await status("revision requested");
      } else if (action === "complete") {
        if (!client || p.status !== "delivered" || p.client_payment !== "paid") fail(403,"A paid delivery is required.");
        await db.query("update public.freelance_projects set status='completed',payout_status='pending',updated_at=now() where id=$1",[id]);
        await event("approval","Client approved delivery. Payout awaits processing.");
      } else if (action === "reject") {
        if(!user.admin || !["submitted","under review"].includes(p.status) || p.approved_listing) fail(403,"Administrator review required.");
        await status("cancelled");await event("rejected",str(body.body,"reason",2000,10));
      } else if (action === "dispute") {
        if(!(client || worker) || !["assigned","in progress","delivered","revision requested"].includes(p.status)) fail(403,"Active participant access required.");
        await db.query("update public.freelance_projects set previous_status=status,status='disputed',updated_at=now() where id=$1",[id]);
        await event("dispute",str(body.body,"dispute reason",4000,10));
        await db.query("insert into public.freelance_support(user_id,project_id,kind,body) values($1,$2,'dispute',$3)",[user.id,id,str(body.body,"dispute reason",4000,10)]);
      } else if (action === "resolve_dispute") {
        if(!user.admin || p.status!=="disputed") fail(403,"Administrator dispute review required.");
        await status(p.previous_status || "in progress");await event("dispute resolved",str(body.body,"resolution",4000,10));
      } else if (action === "cancel") {
        if (!(user.admin || client) || !["submitted","under review","assigned"].includes(p.status) || p.client_payment !== "unpaid") fail(409,"Contact support for paid or active project cancellations.");
        await status("cancelled"); await event("cancel","Project cancelled.");
      } else if (action === "payout") {
        if (!user.admin || p.status !== "completed" || p.payout_status !== "pending") fail(403,"Administrator payout recording required.");
        await db.query("insert into public.freelance_payouts(project_id,reference,recorded_by) values($1,$2,$3)",[id,str(body.reference,"external payout reference",200,5),user.id]);
        await event("payout","Administrator recorded an external payout.");
        await db.query("update public.freelance_projects set payout_status='paid' where id=$1",[id]);
      } else if (action === "review_project") {
        if (p.status !== "completed" || ![p.client_id,p.freelancer_id].includes(user.id)) fail(403,"Only project participants can review completed work.");
        await db.query("insert into public.freelance_reviews(project_id,author_id,rating,body) values($1,$2,$3,$4) on conflict do nothing",[id,user.id,integer(body.rating,"rating",1,5),str(body.body,"review",2000)]);
      } else fail(400,"Unknown action.");
      return {ok:true};
      };
      const result=await execute();
      if(user.admin && ["settings","category","policy","mentor_review","support_status","approve","review","assign","reject","resolve_dispute","payout","cancel"].includes(action))
        await db.query("insert into public.freelance_admin_audit(actor_id,action,target) values($1,$2,$3)",[user.id,"freelance:"+action,typeof body.projectId==="string"?body.projectId.slice(0,80):null]);
      return result;
    });
    return reply(result);
  } catch (e) { return jsonError(e); }
}

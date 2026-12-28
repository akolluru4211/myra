import {NextRequest,NextResponse} from 'next/server';
import {requireStudioAuth} from '@/lib/studio/studio-auth';
import {sameOrigin,jsonError,fail} from '@/lib/freelance/server';
import {queryDb} from '@/lib/db-server';
import {preferredWorkspace} from '@/lib/workspace';
import {getDefaultPortalForRole} from '@/lib/auth/redirect-validator';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){
 try {const user=await requireStudioAuth(req);if(!user)fail(401,'Sign in to choose your workspace.');
 const workspace=await preferredWorkspace(user.userId);
 const role=user.role||'STUDENT';
 const elevated=['ADMIN','SUPER_ADMIN','FOUNDER','EXECUTIVE','HR','EMPLOYEE','COLLEGE_ADMIN','PLACEMENT_OFFICER'].includes(role.toUpperCase());
 return NextResponse.json({workspace,destination:elevated?getDefaultPortalForRole(role):workspace==='freelancer'?'/freelance':'/dashboard'},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return jsonError(e);}
}
export async function POST(req:NextRequest){
 try {sameOrigin(req);const user=await requireStudioAuth(req);if(!user)fail(401,'Sign in to choose your workspace.');
 const body=await req.json();if(!['student','freelancer'].includes(body?.workspace))fail(400,'Choose Student or Freelancer.');
 // Workspace is a preference, never an administrator or employee role.
 await queryDb(`insert into public.edworld_workspace_preferences(user_id,workspace) values($1,$2)
 on conflict(user_id) do update set workspace=excluded.workspace,updated_at=now()`,[user.userId,body.workspace]);
 return NextResponse.json({workspace:body.workspace,destination:body.workspace==='freelancer'?'/freelance':'/dashboard'});
 }catch(e){return jsonError(e);}
}

import { queryDb } from '@/lib/db-server';
export type Workspace = 'student' | 'freelancer';
export async function preferredWorkspace(userId:string):Promise<Workspace> {
  const {rows}=await queryDb<{workspace:Workspace}>('select workspace from public.edworld_workspace_preferences where user_id=$1::uuid',[userId]);
  return rows[0]?.workspace === 'freelancer' ? 'freelancer' : 'student';
}

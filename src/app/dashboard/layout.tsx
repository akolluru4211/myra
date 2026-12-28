import React from "react";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {resolveVerifiedSession} from '@/lib/auth/verified-session';
import {preferredWorkspace} from '@/lib/workspace';

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session=await resolveVerifiedSession(cookies().get('edworld_session')?.value);
  const mode=session ? await preferredWorkspace(session.userId).catch(()=>null) : null;
  if(mode==='freelancer') redirect('/freelance');
  return (
    <ErrorBoundary moduleName="Dashboard Hub">
      {children}
    </ErrorBoundary>
  );
}

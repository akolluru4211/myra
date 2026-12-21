"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { UserRole } from "@/lib/types";
import PageLoadingScreen from "@/components/ui/PageLoadingScreen";
import { resolveOnboardingReturnDestination } from "@/lib/auth/redirect-validator";

interface AuthGuardProps {
  children: React.ReactNode;
  allowedRoles?: (UserRole | string)[];
  requireAuth?: boolean;
}

export default function AuthGuard({
  children,
  allowedRoles,
  requireAuth = true,
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, profile, role, loading, sessionCheckFailed, retrySessionCheck } = useAuth();

  const destination = (() => {
    if (loading || (requireAuth && sessionCheckFailed)) return null;

    // 1. Not Authenticated
    if (requireAuth && !user) {
      const currentPath = pathname && typeof window !== "undefined" ? pathname + window.location.search : "";
      const redirectUrl = currentPath ? `&redirectUrl=${encodeURIComponent(currentPath)}` : "";
      return `/login?reauth=1${redirectUrl}`;
    }

    // 2. Role-Based Access Control (RBAC) Verification
    if (requireAuth && user && allowedRoles && allowedRoles.length > 0) {
      const currentRole = role || "CLIENT";
      const normalizedAllowed = allowedRoles.map((r) => r.toUpperCase());

      // If user's role is not permitted for this page
      if (!normalizedAllowed.includes(currentRole.toUpperCase())) {
        // Redirect to their permitted portal
        let targetPortal = "/dashboard";
        if (currentRole === "EMPLOYEE") targetPortal = "/employee";
        else if (currentRole === "HR") targetPortal = "/hr";
        else if (currentRole === "FOUNDER" || currentRole === "EXECUTIVE") targetPortal = "/founder";
                else if (currentRole === "COLLEGE_ADMIN" || currentRole === "PLACEMENT_OFFICER") targetPortal = "/colleges";
        else if (currentRole === "ADMIN" || currentRole === "SUPER_ADMIN") targetPortal = "/admin";

        return targetPortal;
      }
    }

    const isOnboardingPage = pathname === "/onboarding" || pathname?.startsWith("/onboarding/");
    if (requireAuth && user && (!role || role === "CLIENT") && profile?.onboarding_completed && isOnboardingPage) {
      const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
      return resolveOnboardingReturnDestination(params, role || undefined);
    }

    return null;
  })();

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  if (requireAuth && sessionCheckFailed) {
    return (
      <main className="grid min-h-[50vh] place-items-center p-6 text-center">
        <div>
          <p role="alert" className="text-[#f3d58e]">We couldn’t verify your session. Try again in a moment.</p>
          <button onClick={retrySessionCheck} className="mt-4 rounded-lg min-h-11 bg-[#e7bf61] px-4 py-2 font-semibold text-[#151515]">
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (loading || destination) {
    return <PageLoadingScreen />;
  }

  return <>{children}</>;
}

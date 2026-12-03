"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { UserRole } from "@/lib/types";
import PageLoadingScreen from "@/components/ui/PageLoadingScreen";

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
  const { user, profile, role, loading } = useAuth();

  const destination = (() => {
    if (loading) return null;

    // 1. Not Authenticated
    if (requireAuth && !user) {
      const redirectUrl = pathname ? `?redirectUrl=${encodeURIComponent(pathname)}` : "";
      return `/auth/login${redirectUrl}`;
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
      return "/dashboard";
    }

    return null;
  })();

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  if (loading || destination) {
    return <PageLoadingScreen />;
  }

  return <>{children}</>;
}

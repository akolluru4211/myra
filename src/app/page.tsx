"use client";

import React, { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { needsOAuthRestart } from "@/lib/auth/oauth-recovery";
import { useAuth } from "@/lib/auth-context";
import { resolvePostSignInDestination } from "@/lib/auth/redirect-validator";
import SignupPage from "@/app/auth/signup/page";
import LoginPage from "@/app/auth/login/page";

function DirectAuthEntry() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, loading } = useAuth();
  const mode = searchParams?.get("mode");
  const restartOAuth = needsOAuthRestart(searchParams?.get("error_code"));

  // If already authenticated, route directly into the user's EdWorld workspace
  useEffect(() => {
    if (!restartOAuth && !loading && user) {
      const { destination } = resolvePostSignInDestination({
        role: user.role || "CLIENT",
        onboardingCompleted: profile?.onboarding_completed,
        careerStage: profile?.careerStage || user.careerStage,
      });
      router.replace(destination);
    }
  }, [loading, user, profile, router, restartOAuth]);

  if (restartOAuth || mode === "login" || mode === "signin") {
    return <LoginPage />;
  }

  return <SignupPage />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center text-xs font-medium text-neutral-500">
          Loading EdWorld Co...
        </div>
      }
    >
      <DirectAuthEntry />
    </Suspense>
  );
}

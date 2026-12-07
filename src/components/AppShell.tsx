"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { CURRENT_TOS_VERSION, CURRENT_PRIVACY_VERSION } from "@/lib/types";
import ReconsentModal from "@/components/legal/ReconsentModal";
import ModernEdworldNavbar from "@/components/layout/ModernEdworldNavbar";
import CurvySideDock from "@/components/layout/CurvySideDock";
import CookieConsentBanner from "@/components/ui/CookieConsentBanner";
import SubscriptionExpiryBanner from "@/components/ui/SubscriptionExpiryBanner";
import AegisClientShield from "@/components/security/AegisClientShield";
import MobileBottomNav from "@/components/mobile/ui/MobileBottomNav";
import { cn } from "@/lib/utils";

const MyraChatbot = dynamic(() => import("@/components/ai/MyraChatbot"), { ssr: false });

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [showReconsent, setShowReconsent] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [myraRequest, setMyraRequest] = useState<{ prompt?: string } | null>(null);

  const isLandingPage = pathname === "/";
  const isAuthPage =
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/auth/login" ||
    pathname === "/auth/admin-login" ||
    pathname === "/auth/signup" ||
    pathname?.startsWith("/auth/");

  const isMobilePrototype = pathname === "/mobile" || pathname?.startsWith("/mobile/");
  const isAdminPage = pathname === "/admin" || pathname?.startsWith("/admin/");

  useEffect(() => {
    const requestMyra = (event: Event) => {
      const prompt = (event as CustomEvent<{ prompt?: string }>).detail?.prompt;
      setMyraRequest((previous) => previous ?? { prompt });
    };
    window.addEventListener("open-myra-copilot", requestMyra);
    return () => window.removeEventListener("open-myra-copilot", requestMyra);
  }, []);

  useEffect(() => {
    if (user) {
      const isOutdated =
        (user.tosVersion && user.tosVersion !== CURRENT_TOS_VERSION) ||
        (user.privacyVersion && user.privacyVersion !== CURRENT_PRIVACY_VERSION);
      if (isOutdated) {
        setShowReconsent(true);
      }
    }
  }, [user]);

  useEffect(() => {
    if (!user || pathname !== "/dashboard") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("myra") !== "1") return;
    url.searchParams.delete("myra");
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new CustomEvent("open-myra-copilot"));
  }, [pathname, user]);

  const handleReconsentAccept = async () => {
    setShowReconsent(false);
  };

  // Dedicated standalone rendering for Mobile Prototype canvas
  if (isMobilePrototype) {
    return (
      <div className="min-h-screen bg-white text-black font-sans antialiased">
        {children}
        <AegisClientShield />
      </div>
    );
  }

  // Standalone Clean rendering for Authentication Pages
  if (isAuthPage) {
    return (
      <div className="min-h-screen w-full bg-white text-black font-sans antialiased relative overflow-hidden selection:bg-[#2563EB] selection:text-white">
        <div className="relative z-10 has-[[data-page-loading]]:z-auto w-full min-h-screen flex flex-col">
          {children}
        </div>
        <CookieConsentBanner />
        <AegisClientShield />
      </div>
    );
  }

  // Dedicated standalone rendering for Admin Operations Portal (No student navbar, footer, or chatbot)
  if (isAdminPage) {
    return (
      <div className="min-h-screen w-full bg-white text-black font-sans antialiased selection:bg-[#2563EB] selection:text-white relative">
        {children}
        <AegisClientShield />
      </div>
    );
  }

  // Dedicated standalone rendering for Root Auth / Landing Page (No outer navbar, footer, or floating chatbot)
  if (isLandingPage) {
    return (
      <div className="min-h-screen w-full bg-white text-black font-sans antialiased relative selection:bg-black selection:text-white">
        {children}
        <CookieConsentBanner />
        <AegisClientShield />
      </div>
    );
  }

  // Modern Full-Width Layout with Curvy Side Dock
  return (
    <div
      className={cn(
        "student-workspace min-h-screen flex flex-col font-sans antialiased selection:bg-[#2563EB] selection:text-white relative overflow-x-clip",
        sidebarOpen ? "lg:pl-60 xl:pl-[17rem]" : "lg:pl-20",
        "bg-background text-foreground"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-[#2563EB] focus:text-white focus:rounded-xl focus:shadow-md focus:font-bold focus:text-xs"
      >
        Skip to main content
      </a>

      {/* Curvy Floating Side Navigation Dock for Desktop */}
      <CurvySideDock expanded={sidebarOpen} onToggle={() => setSidebarOpen((open) => !open)} />

      {/* Modern Sticky Glassmorphic Navbar */}
      <div className="student-header-wrap relative z-40">
        <ModernEdworldNavbar sidebarVisible={sidebarOpen} />
      </div>

      {/* Main Workspace Container */}
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "flex-1 outline-none relative z-10 has-[[data-page-loading]]:z-auto",
          isLandingPage
            ? "w-full"
            : "student-main page-content w-full mx-auto pb-4 sm:pb-8",
          Boolean(user && !isLandingPage) && "pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-6"
        )}
      >
        {user && !isLandingPage && <SubscriptionExpiryBanner />}
        {children}
      </main>


      {/* Mobile Bottom Navigation for Authenticated Users */}
      {user && !isLandingPage && <MobileBottomNav />}

      <ReconsentModal
        isOpen={showReconsent}
        onAccept={handleReconsentAccept}
      />

      {/* Floating Smart Career & Study Mentor */}
      {myraRequest && <MyraChatbot showLauncher={false} initiallyOpen initialPrompt={myraRequest.prompt} />}

      {/* Global Privacy & Cookie Consent */}
      <CookieConsentBanner />

      {/* Autonomous Client Cyber-Defense & Anti-Bot Telemetry Shield */}
      <AegisClientShield />
    </div>
  );
}


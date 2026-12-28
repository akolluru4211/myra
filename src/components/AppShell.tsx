"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from 'next/link';
import { useAuth } from "@/lib/auth-context";
import { CURRENT_TOS_VERSION, CURRENT_PRIVACY_VERSION } from "@/lib/types";
import ReconsentModal from "@/components/legal/ReconsentModal";
import ModernEdworldNavbar from "@/components/layout/ModernEdworldNavbar";
import CurvySideDock from "@/components/layout/CurvySideDock";
import CookieConsentBanner from "@/components/ui/CookieConsentBanner";
import SubscriptionExpiryBanner from "@/components/ui/SubscriptionExpiryBanner";
import AegisClientShield from "@/components/security/AegisClientShield";
import MobileBottomNav from "@/components/mobile/ui/MobileBottomNav";
import MyraAssistantDrawer from "@/components/myra/MyraAssistantDrawer";
import { cn } from "@/lib/utils";

import StudentMyra from "./StudentMyra";
import EdThonSpotlight from "@/components/EdThonSpotlight";
import WorkspaceRouting from './WorkspaceRouting';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [showReconsent, setShowReconsent] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
    if (user) {
      const isOutdated =
        (user.tosVersion && user.tosVersion !== CURRENT_TOS_VERSION) ||
        (user.privacyVersion && user.privacyVersion !== CURRENT_PRIVACY_VERSION);
      if (isOutdated) {
        setShowReconsent(true);
      }
    }
  }, [user]);

  const handleReconsentAccept = async () => {
    setShowReconsent(false);
  };

  if (pathname === "/ed-thon/2027" || pathname === "/ed-thon/career" || pathname === "/ed-thon/reviews" || pathname?.startsWith("/ed-thon/passports/")) {
    return <div className="edthon-workspace min-h-screen bg-background text-foreground">{children}<AegisClientShield /></div>;
  }

  if(pathname==='/myra') {
    return <div className="bg-background text-foreground min-h-screen"><header className="mx-auto max-w-5xl px-4 sm:px-8 py-4 border-b border-border"><Link className="inline-flex items-center min-h-11 underline" href="/workspace">← Back to your workspace</Link></header>{children}{user&&<StudentMyra key={user.uid}/>}<CookieConsentBanner/><AegisClientShield/></div>;
  }
  if (pathname === "/freelance" || pathname?.startsWith("/freelance/")) {
    return <div className="bg-background text-foreground min-h-screen">{children}{user && <StudentMyra key={user.uid}/>}<CookieConsentBanner/><AegisClientShield/></div>;
  }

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
      <div className="min-h-screen w-full bg-white text-black font-sans antialiased relative overflow-hidden selection:bg-brand selection:text-white">
        <div className="relative z-10 has-[[data-page-loading]]:z-auto w-full max-w-full overflow-x-hidden min-h-screen flex flex-col">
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
      <div className="min-h-screen w-full bg-white text-black font-sans antialiased selection:bg-brand selection:text-white relative">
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
        "student-workspace min-h-screen flex flex-col font-sans antialiased selection:bg-brand selection:text-white relative overflow-x-clip",
        sidebarOpen ? "lg:pl-60 xl:pl-[17rem]" : "lg:pl-20",
        "bg-background text-foreground"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-brand focus:text-white focus:rounded-xl focus:shadow-md focus:font-bold focus:text-xs"
      >
        Skip to main content
      </a>

      <WorkspaceRouting/>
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
          "flex-1 min-w-0 max-w-full overflow-x-hidden outline-none relative z-10 has-[[data-page-loading]]:z-auto",
          isLandingPage
            ? "w-full"
            : "student-main page-content w-full mx-auto pb-4 sm:pb-8",
          Boolean(user && !isLandingPage) && "pb-6"
        )}
      >
        {user && !isLandingPage && <SubscriptionExpiryBanner />}
        {children}
      </main>


      {user && !/^\/(employee|hr|founder|business)(\/|$)/.test(pathname || "") && <MobileBottomNav />}
      {user && !pathname?.startsWith("/ed-thon") && <EdThonSpotlight popup inline={false}/>}
      {user && <StudentMyra key={user.uid} />}
      <ReconsentModal
        isOpen={showReconsent}
        onAccept={handleReconsentAccept}
      />

      {/* Global Privacy & Cookie Consent */}
      <CookieConsentBanner />

      {/* Autonomous Client Cyber-Defense & Anti-Bot Telemetry Shield */}
      <AegisClientShield />

      {/* Global Everyday Student Assistant (Myra AI) */}
      {user && !isLandingPage && <MyraAssistantDrawer />}
    </div>
  );
}

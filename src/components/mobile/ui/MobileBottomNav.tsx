"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, BookOpen, Users, Menu, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export type MobileTab =
  | "home"
  | "explore"
  | "applications"
  | "community"
  | "profile"
  | "dashboard"
  | "learn"
  | "network"
  | "menu";

interface MobileBottomNavProps {
  className?: string;
  activeTab?: MobileTab;
  onTabChange?: (tab: MobileTab) => void;
  applicationsBadge?: number;
  triggerRef?: React.Ref<HTMLButtonElement>;
}

export function MobileBottomNav({
  className,
  activeTab,
  onTabChange,
  applicationsBadge,
  triggerRef,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  // Detect virtual keyboard and chat panel state on mobile
  const isPrototype = Boolean(onTabChange);
  useEffect(() => {
    if (isPrototype) return;
    const handleOpenChat = () => setIsChatOpen(true);
    const handleCloseChat = () => setIsChatOpen(false);

    if (typeof window !== "undefined") {
      window.addEventListener("open-myra-copilot", handleOpenChat);
      window.addEventListener("close-myra-copilot", handleCloseChat);

      const handleViewportResize = () => {
        const vv = window.visualViewport;
        if (!vv) return;
        const keyboardOpen = vv.scale === 1 && window.innerHeight - vv.height > 150;
        setIsKeyboardVisible(keyboardOpen);
      };

      window.visualViewport?.addEventListener("resize", handleViewportResize);

      return () => {
        window.removeEventListener("open-myra-copilot", handleOpenChat);
        window.removeEventListener("close-myra-copilot", handleCloseChat);
        window.visualViewport?.removeEventListener("resize", handleViewportResize);
      };
    }
  }, [isPrototype]);

  // If onTabChange is provided, we are in prototype / simulator mode
  if (onTabChange) {
    const protoTabs: { id: MobileTab; label: string; icon: any; badge?: number }[] = [
      { id: "home", label: "Home", icon: LayoutDashboard },
      { id: "explore", label: "Explore", icon: BookOpen },
      { id: "applications", label: "Applications", icon: Users, badge: applicationsBadge },
      { id: "community", label: "Community", icon: Users },
      { id: "profile", label: "Profile", icon: Menu },
    ];

    return (
      <nav
        aria-label="Mobile Bottom Navigation Prototype"
        className={cn(
          "bg-white border-t border-border px-2 py-1 flex items-center justify-around shadow-sm select-none",
          className
        )}
      >
        {protoTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "relative flex flex-col items-center justify-center flex-1 min-h-[48px] py-1 px-1 rounded-lg transition-colors duration-150 outline-none",
                isActive ? "text-foreground" : "text-foreground hover:text-foreground"
              )}
              aria-label={tab.label}
            >
              <div className="relative">
                <Icon
                  className={cn(
                    "w-5 h-5 transition-transform duration-150",
                    isActive ? "stroke-[2.2]" : "stroke-[1.7]"
                  )}
                />
                {Boolean(tab.badge && tab.badge > 0) && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-background text-white text-[9px] font-bold flex items-center justify-center">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span
                className={cn(
                  "text-[10px] mt-1 font-medium",
                  isActive ? "font-bold text-foreground" : "text-foreground"
                )}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    );
  }

  const handleOpenMyra = (e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-myra-copilot"));
    }
  };

  const handleOpenMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-nav-drawer"));
    }
  };

  const tabs = [
    {
      id: "home",
      href: "/dashboard",
      label: "Home",
      icon: LayoutDashboard,
      isActive: (p: string) => p === "/dashboard" || p === "/",
    },
    {
      id: "learn",
      href: "/learn",
      label: "Learn",
      icon: BookOpen,
      isActive: (p: string) => p === "/learn" || p.startsWith("/learn/") || p === "/dsa" || p.startsWith("/dsa/"),
    },
    {
      id: "network",
      href: "/network",
      label: "Network",
      icon: Users,
      isActive: (p: string) => p === "/network" || p.startsWith("/network/") || p === "/squads" || p.startsWith("/squads/"),
    },
    {
      id: "myra",
      href: "#myra",
      label: "Myra",
      icon: Sparkles,
      isAction: true,
      onClick: handleOpenMyra,
      isActive: () => false,
    },
    {
      id: "menu",
      href: "#menu",
      label: "Menu",
      icon: Menu,
      isAction: true,
      onClick: handleOpenMenu,
      isActive: () => false,
    },
  ];

  if (isKeyboardVisible || isChatOpen) {
    return null; // hide dock cleanly when virtual keyboard is raised or chat is active
  }

  return (
    <div
      className={cn(
        "student-tab-bar fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-slate-200 bg-white lg:hidden",
        className
      )}
    >

      <div className="relative w-full max-w-xl">
        <nav
          aria-label="Mobile navigation"
          className="grid grid-cols-[1fr_1fr_1.25fr_1fr_1fr] sm:grid-cols-5 gap-0.5 px-1 py-1 text-slate-700"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.isActive(pathname || "");

            if (tab.isAction) {
              return (
                <button
                  key={tab.id}
                  ref={tab.id === "menu" ? triggerRef : undefined}
                  type="button"
                  onClick={tab.onClick}
                  aria-label={tab.label}
                  className="flex min-h-12 min-w-12 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-neutral-700"
                >
                  <Icon className="w-5 h-5 stroke-[2] transition-transform" />
                  <span className="text-xs font-medium">
                    {tab.label}
                  </span>
                </button>
              );
            }

            return (
              <Link
                key={tab.id}
                href={tab.href}
                aria-label={tab.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 min-w-12 flex-col items-center justify-center gap-1 rounded-lg px-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-neutral-700",
                  active
                    ? "text-blue-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon className={cn("w-5 h-5 transition-transform", active ? "stroke-[2.4]" : "stroke-[2]")} />
                <span
                  className={cn(
                    "text-xs",
                    active ? "font-semibold" : "font-medium"
                  )}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export default MobileBottomNav;

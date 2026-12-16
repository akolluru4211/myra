"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Home,
  Users,
  BookOpen,
  Briefcase,
  User,
  Hammer,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  matchPrefixes: string[];
}

const PRIMARY_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home, matchPrefixes: ["/dashboard"] },
  { href: "/squads", label: "Community", icon: Users, matchPrefixes: ["/squads", "/events", "/ed-thon", "/network", "/messages"] },
  { href: "/learn", label: "Learn", icon: BookOpen, matchPrefixes: ["/learn", "/dsa", "/aptitude", "/daily", "/focus"] },
  { href: "/opportunities", label: "Opportunities", icon: Briefcase, matchPrefixes: ["/opportunities", "/jobs", "/internships"] },
  { href: "/profile", label: "Profile", icon: User, matchPrefixes: ["/profile", "/resumes", "/student-record", "/interviews"] },
];

export default function CurvySideDock({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const pathname = usePathname();

  const isActive = (item: NavItem) => {
    if (!pathname) return false;
    return item.matchPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
  };

  const isBuildActive = Boolean(pathname && (pathname.startsWith("/edbuild") || pathname.startsWith("/projects")));

  return (
    <>
      <aside
        id="desktop-side-menu"
        aria-label="Student navigation"
        className={cn(
          "hidden lg:flex fixed inset-y-0 left-0 z-40",
          "border-r border-slate-200 bg-white text-black",
          "flex-col py-4 gap-3 overflow-hidden",
          expanded ? "w-60 px-3" : "w-20 px-2"
        )}
      >
        <div className={cn("flex shrink-0 items-center gap-3", expanded ? "px-2" : "justify-center")}>
          <Link
            href="/dashboard"
            title="EdToday Home"
            aria-label="EdToday Home"
            className="w-11 h-11 rounded-2xl flex items-center justify-center bg-black p-1.5 border border-slate-200"
          >
            <Image src="/images/edworld-mark.png" alt="EdWorld Logo" width={32} height={32} className="w-full h-full object-contain" priority />
          </Link>
          {expanded && <span className="text-base font-bold tracking-tight text-black">EdWorld Co.</span>}
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse side menu" : "Expand side menu"}
          onClick={onToggle}
          className="mx-1 flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          {expanded ? <ChevronLeft aria-hidden="true" size={16} /> : <ChevronRight aria-hidden="true" size={16} />}
          {expanded && <span>Collapse menu</span>}
        </button>

        {/* 5 Core Navigation Sections */}
        <nav id="desktop-side-menu-links" className="flex-1 space-y-1.5 overflow-y-auto px-1 py-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "min-h-11 rounded-xl flex items-center transition-colors",
                  expanded ? "gap-3 px-3" : "justify-center",
                  active
                    ? "bg-emerald-600 text-white font-semibold"
                    : "text-slate-700 hover:bg-slate-100 hover:text-black"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {expanded && <span className="text-sm">{item.label}</span>}
              </Link>
            );
          })}

          {/* Prominent Build Entry (accessible under Community & workspace) */}
          <div className="pt-3 mt-3 border-t border-slate-200">
            <Link
              href="/edbuild"
              title="Build Studio"
              className={cn(
                "min-h-11 rounded-xl flex items-center transition-colors border",
                expanded ? "gap-3 px-3" : "justify-center",
                isBuildActive
                  ? "bg-emerald-50 border-emerald-600 text-emerald-800 font-semibold"
                  : "border-slate-200 text-black hover:border-emerald-600"
              )}
            >
              <Hammer className="w-4 h-4 shrink-0 text-emerald-600" />
              {expanded && <span className="text-sm">Build Studio</span>}
            </Link>
          </div>
        </nav>
      </aside>

      {/* Mobile 5-Section Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 flex items-center justify-around py-1.5 px-1"
      >
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] font-medium",
                active ? "text-emerald-700 font-semibold" : "text-slate-600"
              )}
            >
              <Icon className={cn("w-4 h-4 mb-0.5", active && "text-emerald-600")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

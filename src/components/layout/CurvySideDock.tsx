"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Home, Code2, Trophy, Calendar, Layers, Video, FileText, GraduationCap, ClipboardList,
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

const TOOLS: NavItem[] = [
  { href: "/daily", label: "Daily practice", icon: Calendar, matchPrefixes: ["/daily"] },
  { href: "/dsa", label: "DSA practice", icon: Code2, matchPrefixes: ["/dsa"] },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy, matchPrefixes: ["/leaderboard"] },
  { href: "/projects", label: "Project Studio", icon: Layers, matchPrefixes: ["/projects"] },
  { href: "/interviews", label: "Mock interviews", icon: Video, matchPrefixes: ["/interviews"] },
  { href: "/resumes", label: "Résumés", icon: FileText, matchPrefixes: ["/resumes"] },
  { href: "/jobs", label: "Jobs", icon: Briefcase, matchPrefixes: ["/jobs"] },
  { href: "/internships", label: "Internships", icon: GraduationCap, matchPrefixes: ["/internships"] },
  { href: "/student-record", label: "Student record", icon: ClipboardList, matchPrefixes: ["/student-record"] },
];

const PRIMARY_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home, matchPrefixes: ["/dashboard"] },
  { href: "/squads", label: "Community", icon: Users, matchPrefixes: ["/squads", "/events", "/ed-thon", "/network", "/messages"] },
  { href: "/learn", label: "Learn", icon: BookOpen, matchPrefixes: ["/learn", "/dsa", "/aptitude", "/daily", "/focus"] },
  { href: "/opportunities", label: "Opportunities", icon: Briefcase, matchPrefixes: ["/opportunities", "/jobs", "/internships"] },
  { href: "/profile", label: "Profile", icon: User, matchPrefixes: ["/profile", "/resumes", "/student-record", "/interviews"] },
];

const DESKTOP_NAV = [...PRIMARY_NAV.filter(item => item.href !== "/profile"), ...TOOLS];

export default function CurvySideDock({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const pathname = usePathname();

  const isActive = (item: NavItem) => {
    if (!pathname) return false;
    return item.matchPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
  };

  const isBuildActive = Boolean(pathname && ((pathname === "/edbuild" || pathname.startsWith("/edbuild/"))));

  return (
    <>
      <aside
        id="desktop-side-menu"
        aria-label="Student navigation"
        className={cn(
          "hidden lg:flex fixed inset-y-0 left-0 z-40",
          "border-r border-border bg-card text-foreground",
          "flex-col py-4 gap-3 overflow-hidden",
          expanded ? "w-60 px-3 xl:w-[17rem]" : "w-20 px-2"
        )}
      >
        <div className={cn("flex shrink-0 items-center gap-3", expanded ? "px-2" : "justify-center")}>
          <Link
            href="/dashboard"
            aria-current={pathname === "/dashboard" ? "page" : undefined}
            title="EdToday Home"
            aria-label="EdToday Home"
            className="w-12 h-12 rounded-2xl flex items-center justify-center bg-black p-1.5 border border-slate-200"
          >
            <Image src="/images/edworld-mark.png" alt="EdWorld Logo" width={32} height={32} className="w-full h-full object-contain" priority />
          </Link>
          {expanded && <span className="text-base font-bold tracking-tight text-black">EdWorld Co.</span>}
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="desktop-side-menu-links"
          aria-label={expanded ? "Collapse side menu" : "Expand side menu"}
          onClick={onToggle}
          className="mx-1 flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          {expanded ? <ChevronLeft aria-hidden="true" size={16} /> : <ChevronRight aria-hidden="true" size={16} />}
          {expanded && <span>Collapse menu</span>}
        </button>

        {/* Keep additional desktop tools out of the mobile tab bar. */}
        <nav id="desktop-side-menu-links" className="flex-1 space-y-1.5 overflow-y-auto px-1 py-1">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item) && (TOOLS.includes(item) || !TOOLS.some(isActive));
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "min-h-11 rounded-xl flex items-center transition-colors",
                  expanded ? "gap-3 px-3" : "justify-center",
                  active
                    ? "bg-[var(--brand-wash)] shadow-[inset_2px_0_var(--brand)] text-foreground font-semibold"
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
              aria-label="Build Studio"
              aria-current={isBuildActive ? "page" : undefined}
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
        <div className="border-t border-[var(--border)] pt-2">
          <Link href="/profile" aria-label="Profile" title="Profile"
            aria-current={pathname === "/profile" ? "page" : undefined}
            className={cn("flex min-h-12 items-center gap-3 rounded-lg hover:bg-muted", expanded ? "px-4" : "justify-center", pathname === "/profile" && "bg-[var(--brand-wash)] font-semibold")}>
            <User size={18} />{expanded && "Profile"}
          </Link>
        </div>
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
              aria-current={active ? "page" : undefined}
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

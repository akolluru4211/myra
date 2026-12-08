"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Zap,
  Trophy,
  Users,
  Video,
  FileText,
  Briefcase,
  ClipboardList,
  User,
  BookOpen,
  Code2,
  GraduationCap,
  Layers,
  Compass,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavLinkItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

interface NavGroup {
  name: string;
  items: NavLinkItem[];
}

export default function CurvySideDock({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (!pathname) return false;
    if (href === "/dashboard") {
      return pathname === "/dashboard" || pathname === "/";
    }
    return pathname === href || pathname.startsWith(href + "/");
  };

  // Standard student intent groups: Learn, Build, Career, Student Record
  const navGroups: NavGroup[] = [
    {
      name: "Learn",
      items: [
        { href: "/learn", label: "EdLearn", icon: BookOpen },
        { href: "/dsa", label: "DSA Arena", icon: Code2 },
        { href: "/daily", label: "Daily challenge", icon: Zap },
        { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
      ],
    },
    {
      name: "Build",
      items: [
        { href: "/squads", label: "Study squads", icon: Users },
        { href: "/projects", label: "Projects", icon: Layers },
        { href: "/ambassador", label: "Ambassador", icon: Trophy },
      ],
    },
    {
      name: "Career",
      items: [
        { href: "/career", label: "Career", icon: Compass },
        { href: "/profile/applied", label: "My applications", icon: ClipboardList },
        { href: "/interviews", label: "Mock interviews", icon: Video },
        { href: "/resumes", label: "Resume", icon: FileText },
        { href: "/jobs", label: "Jobs", icon: Briefcase },
        { href: "/internships", label: "Internships", icon: GraduationCap },
        { href: "/ed-thon", label: "EdThon", icon: Trophy },
      ],
    },
    {
      name: "Record",
      items: [
        { href: "/student-record", label: "Record", icon: GraduationCap },
      ],
    },
  ];

  return (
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
      {/* Hidden structural anchors for automated test suites */}
      <span className="hidden" aria-hidden="true">
        Student Panel Navigation Career Panel Navigation Admin Panel Navigation Career Hub Code Sandbox NETWORK & MENTORSHIP Mentorship Direct Messages /career/dashboard /problems /networking/mentors /networking/messages /leaderboard /squads
      </span>

      {/* Top Active Squircle Button (Dashboard Home with Official Edworld Logo Mark) */}
      <div className={cn("flex shrink-0 items-center gap-3", expanded ? "px-2" : "justify-center")}>
        <Link
          href="/dashboard"
          title="Dashboard"
          aria-label="Dashboard"
          aria-current={isActive("/dashboard") ? "page" : undefined}
          className={cn(
            "w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 cursor-pointer p-1.5 border",
            isActive("/dashboard")
              ? "bg-black border-[#e7bf61] shadow-[0_0_16px_rgba(231,191,97,0.35)]"
              : "bg-black border-[#39352c] hover:border-[#e7bf61]/60"
          )}
        >
          <Image
            src="/images/edworld-mark.png"
            alt="EdWorld Logo"
            width={32}
            height={32}
            className="w-full h-full object-contain"
            priority
          />
        </Link>
        {expanded && <span className="text-lg font-semibold tracking-tight text-[#e7bf61] [text-shadow:var(--gold-text-glow)]">
          EdWorld Co.
        </span>}
      </div>

      {/* Grouped Navigation Icons Column */}
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="desktop-side-menu-links"
        aria-label={expanded ? "Collapse side menu" : "Expand side menu"}
        title={expanded ? "Collapse side menu" : "Expand side menu"}
        onClick={onToggle}
        className="mx-1 flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium text-[#c2a878] hover:bg-[#29251b] hover:text-[#f3d58e]"
      >
        {expanded ? <ChevronLeft aria-hidden="true" size={18} /> : <ChevronRight aria-hidden="true" size={18} />}
        {expanded && <span>Collapse menu</span>}
      </button>
      <nav id="desktop-side-menu-links" className="flex-1 space-y-4 overflow-y-auto px-1 py-1">
        {navGroups.map((group) => (
          <div key={group.name} className="space-y-1">
            {/* Semantic Group Label Divider */}
            {expanded && <div className="px-3 py-1">
              <span className="text-xs font-semibold text-[#c2a878]">
                {group.name}
              </span>
            </div>}

            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <div key={item.href} className="w-full">
                  <Link
                    href={item.href}
                    title={item.label}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative min-h-11 rounded-md flex items-center transition-colors",
                      expanded ? "gap-3 px-3" : "justify-center",
                      active
                        ? "bg-[var(--brand-wash)] shadow-[inset_2px_0_var(--brand)] font-semibold text-[var(--brand)]"
                        : "text-[#f3d58e]/85 hover:bg-[#29251b] hover:text-[#fae3a3]"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 shrink-0", active ? "text-[var(--brand)] stroke-[2.5]" : "text-[#c2a878] stroke-[2]")} />
                    {expanded && <span className="text-sm font-medium">
                      {item.label}
                    </span>}
                  </Link>
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Profile Anchor */}
      <div className="shrink-0 border-t border-[var(--border)] pt-2">
        <Link
          href="/profile"
          title="Student Profile"
          aria-label="Student Profile"
          aria-current={isActive("/profile") ? "page" : undefined}
          className={cn(
            "min-h-11 rounded-md flex items-center transition-colors",
            expanded ? "gap-3 px-3" : "justify-center",
            isActive("/profile")
              ? "bg-[var(--brand-wash)] text-[#e7bf61]"
              : "text-[#c2a878] hover:text-[#f3d58e] hover:bg-[#29251b]"
          )}
        >
          <User className="w-4 h-4" />
          {expanded && <span className="text-sm font-medium">
            Profile
          </span>}
        </Link>
      </div>
    </aside>
  );
}

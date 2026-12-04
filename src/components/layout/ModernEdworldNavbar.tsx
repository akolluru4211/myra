"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  Menu,
  X,
  BookOpen,
  Code2,
  Compass,
  Briefcase,
  FileText,
  Video,
  User as UserIcon,
  LogOut,
  ChevronDown,
  LayoutDashboard,
  Sparkles,
  Users,
  Layers,
  Lock,
  ArrowRight,
  Search,
  Plus,
  MessageSquare,
  ShieldCheck,
  Award,
  HelpCircle,
  Zap,
  Trophy,
  FileCheck
} from "lucide-react";
import { cn } from "@/lib/utils";
import RoleScopedNotifications from "@/components/notifications/RoleScopedNotifications";
import { useFocusLock } from "@/hooks/useFocusLock";

export default function ModernEdworldNavbar({ sidebarVisible = false }: { sidebarVisible?: boolean }) {
  const pathname = usePathname();
  const { user, profile, logout } = useAuth();
  const { isSessionActive, formattedTimeLeft } = useFocusLock();
  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(false);
  const [toolQuery, setToolQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  // Close menus on route navigation
  useEffect(() => {
    setIsRightDrawerOpen(false);
    setIsProfileMenuOpen(false);
  }, [pathname]);

  // Handle ESC key and focus trap when drawer is open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsRightDrawerOpen(false);
        setIsProfileMenuOpen(false);
      }

      // Focus trap within drawer
      if (isRightDrawerOpen && e.key === "Tab" && drawerRef.current) {
        const focusableElements = drawerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    const handleOpenDrawerEvent = () => {
      setIsRightDrawerOpen(true);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("open-nav-drawer", handleOpenDrawerEvent);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("open-nav-drawer", handleOpenDrawerEvent);
    };
  }, [isRightDrawerOpen]);

  // Manage body scroll locking and keyboard focus restoration on drawer open/close
  useEffect(() => {
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    if (isRightDrawerOpen) {
      previousActiveElementRef.current = document.activeElement as HTMLElement | null;
      document.body.style.overflow = "hidden";
      focusTimer = setTimeout(() => {
        const target = window.matchMedia("(min-width: 640px) and (pointer: fine)").matches
          ? searchInputRef.current ?? closeButtonRef.current
          : closeButtonRef.current;
        target?.focus();
      }, 50);
    } else {
      document.body.style.overflow = "";
      if (previousActiveElementRef.current) {
        previousActiveElementRef.current.focus();
      }
    }

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = "";
    };
  }, [isRightDrawerOpen]);

  // Handle clicking outside drawer
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        isRightDrawerOpen &&
        drawerRef.current &&
        !drawerRef.current.contains(e.target as Node)
      ) {
        setIsRightDrawerOpen(false);
      }
    };
    if (isRightDrawerOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isRightDrawerOpen]);

  const handleOpenMyra = () => {
    setIsRightDrawerOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-myra-copilot"));
    }
  };

  const studentName = profile?.name || user?.name || "Student";
  const initials = studentName
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

// Navigation catalog for the right-side slide-over drawer
  const learningItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, desc: "Overview, streaks & progress" },
    { href: "/learn", label: "Interactive Courses", icon: BookOpen, desc: "CS tracks & verified certs" },
    { href: "/dsa", label: "Practice & DSA Arena", icon: Code2, desc: "1,000+ algorithmic challenges" },
    { href: "/daily", label: "Daily Challenge", icon: Zap, desc: "Practice with a new challenge" },
    { href: "/focus", label: "Focus Lock Studio", icon: Lock, desc: "Distraction blocker & timer" },
    { href: "/projects", label: "Project Studio", icon: Layers, desc: "Engineering problem briefs" },
  ];

  const careerItems = [
    { href: "/career", label: "Career workspace", icon: Compass, desc: "Career planning and preparation" },
    { href: "/career/roadmap", label: "Smart Career Roadmap", icon: Compass, desc: "1, 3, & 5-year trajectories" },
    { href: "/interviews", label: "Interactive Mock Interviews", icon: Video, desc: "46-sector simulated rounds" },
    { href: "/resumes", label: "ATS Resume Architect", icon: FileText, desc: "Single-column Harvard format" },
    { href: "/hackathons", label: "Hackathons", icon: Code2, desc: "Open online and in-person events" },
    { href: "/jobs", label: "Jobs", icon: Briefcase, desc: "Open roles and employer application links" },
    { href: "/internships", label: "Internships", icon: Briefcase, desc: "Internship openings and employer application links" },
  ];

  const communityItems = [
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy, desc: "See student rankings" },
    { href: "/squads", label: "Study Squads", icon: Users, desc: "Study with other students" },
    { href: "/edbuild", label: "EdBuild Squads", icon: Users, desc: "Collaborate on projects & get verified" },
    { href: "/network", label: "Member Directory", icon: Users, desc: "Connect with peers & mentors" },
  ];

  const search = toolQuery.trim().toLowerCase();
  const matchesTool = (item: (typeof learningItems)[number]) =>
    `${item.label} ${item.desc} ${item.href}`.toLowerCase().includes(search);
  const hasToolMatches = [...learningItems, ...careerItems, ...communityItems].some(matchesTool);

  return (
    <>
      <header
        className={cn(
          "w-full select-none",
          "px-4 sm:px-8 py-1 flex items-center"
        )}
      >
        <div className="flex w-full items-center justify-between gap-2 lg:justify-end">
          <Link href={user ? "/dashboard" : "/"} aria-label="EdWorld Co. home" className="relative isolate inline-flex min-h-11 shrink-0 items-center px-1 lg:hidden">
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-1 -z-10 h-4 rounded-full bg-blue-400/70 blur-md" />
            <Image src="/images/edworld-mark.png" alt="" width={32} height={32} className="rounded-lg bg-black" />
          </Link>


          {/* Right: Floating Action Buttons, Myra, Notifications & Auth/Menu */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Live Focus Lock Session Pill */}
            {isSessionActive && (
              <Link
                href="/focus"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-mono font-bold transition-all shadow-xs animate-pulse"
                title="Focus Lock Active - Return to Study Room"
              >
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>{formattedTimeLeft}</span>
              </Link>
            )}

            {/* Focus Studio */}
            <Link
              href="/focus"
              className="hidden 2xl:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-11 text-sm font-medium text-black hover:text-blue-700 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-[#1d4ed8]" />
              <span>Focus Studio</span>
            </Link>

            {pathname !== "/dashboard" && (
  <button
                type="button"
                onClick={handleOpenMyra}
                className="hidden lg:inline-flex px-3 py-1.5 min-h-11 text-sm font-medium text-black hover:text-blue-700 items-center gap-1.5 transition-colors"
                aria-label="Ask Myra AI Companion"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                <span>Ask Myra</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsRightDrawerOpen(true)}
              aria-label="Browse tools"
              title="Browse tools"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 px-2.5 text-sm font-medium text-black hover:text-blue-700"
            >
              <Search aria-hidden="true" className="size-4 text-blue-600" />
              <span className="hidden lg:inline">Browse tools</span>
            </button>
            {/* Real-time Role-Scoped Notifications Bell */}
            {user && <RoleScopedNotifications />}

            {/* User Auth States */}
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                  aria-label="Account menu"
                  aria-expanded={isProfileMenuOpen}
                  className="inline-flex items-center gap-1.5 px-2 py-1.5 min-h-11 text-xs font-semibold text-black hover:text-blue-700 transition-colors touch-target"
                >
                  <div className="w-6 h-6 rounded-full bg-[#1d4ed8] text-white flex items-center justify-center font-bold text-[10px]">
                    {initials || "U"}
                  </div>
                  <span className="hidden xl:inline max-w-[90px] truncate text-slate-800 font-bold">{studentName}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {isProfileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white p-1.5 animate-in fade-in zoom-in-95 duration-150 z-50 shadow-ambient-card border border-neutral-200/80 rounded-2xl">
                    <div className="px-4 py-2 border-b border-blue-100">
                      <p className="text-xs font-bold text-slate-900 truncate">{studentName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                    </div>

                    <Link
                      href="/dashboard"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-black hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-[#1d4ed8]" />
                      <span>Dashboard</span>
                    </Link>

                    <Link
                      href="/profile"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-black hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-[#1d4ed8]" />
                      <span>Profile &amp; Settings</span>
                    </Link>

                    <div className="my-1 border-t border-blue-100" />

                    <button
                      type="button"
                      onClick={async () => {
                        setIsProfileMenuOpen(false);
                        await logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-xl transition-colors text-left cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/login"
                  className="hidden sm:inline-flex items-center justify-center px-3.5 py-1.5 min-h-[44px] rounded-full text-xs font-semibold text-black hover:text-slate-900 hover:bg-neutral-100 transition-all border border-neutral-200/80 touch-target"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 min-h-[44px] rounded-full text-xs font-bold transition-all shadow-sm bg-[#1d4ed8] hover:bg-[#1e40af] text-white touch-target"
                >
                  <span>Join</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            )}

            {/* Right Three-Line Menu Button (Visible on desktop/tablet; on mobile screens with dock, dock Menu tab acts as trigger) */}
            <button
              type="button"
              onClick={() => setIsRightDrawerOpen(!isRightDrawerOpen)}
              className={cn(
                "p-2 sm:px-3 sm:py-1.5 min-h-[44px] min-w-[44px] rounded-full border text-black bg-white transition-all cursor-pointer shadow-xs flex items-center justify-center gap-1.5 touch-target",
                user ? "hidden" : "lg:hidden",
                isRightDrawerOpen
                  ? "border-[#1d4ed8] text-[#1d4ed8] ring-2 ring-[#1d4ed8]/20"
                  : "border-neutral-200 hover:bg-slate-50 hover:border-slate-300"
              )}
              aria-label="Open Right Side Navigation Menu"
              aria-expanded={isRightDrawerOpen}
            >
              <Menu className="w-4 h-4 text-black" />
            </button>
          </div>
        </div>
      </header>

      {/* Right-Side Slide-Over Menu Drawer & Backdrop Overlay */}
      {isRightDrawerOpen && (
        <div
          className="fixed inset-0 bg-slate-950/45 z-50 transition-opacity duration-300 animate-in fade-in"
          aria-hidden="true"
        />
      )}

      <aside
        ref={drawerRef}
        id="workspace-navigation-menu"
        role="dialog"
        aria-modal={isRightDrawerOpen || undefined}
        aria-labelledby="workspace-menu-title"
        aria-hidden={!isRightDrawerOpen}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-blue-100 bg-[#f8fbff] shadow-2xl motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-96 sm:rounded-none",
          isRightDrawerOpen ? "translate-x-0" : "invisible translate-y-full pointer-events-none sm:translate-y-0 sm:translate-x-full"
        )}
      >
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-blue-100 bg-white px-5 py-3">
          <h2 id="workspace-menu-title" className="text-xl font-semibold text-slate-950">Workspace menu</h2>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setIsRightDrawerOpen(false)}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-neutral-100 border border-neutral-200/80 transition-colors cursor-pointer touch-target focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        <div className="shrink-0 border-b border-blue-100 px-4 py-3">
          <label htmlFor="browse-tools-search" className="sr-only">Search tools</label>
          <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-3 focus-within:border-blue-700">
            <Search aria-hidden="true" className="size-4 shrink-0 text-blue-700" />
            <input
              id="browse-tools-search"
              ref={searchInputRef}
              type="search"
              value={toolQuery}
              onChange={(event) => setToolQuery(event.target.value)}
              placeholder="Search courses, interviews, jobs…"
              className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent text-base text-slate-950 focus:outline-none sm:text-sm"
            />
          </div>
          {search && !hasToolMatches && <p role="status" className="mt-2 text-sm text-slate-600">No tools match that search.</p>}
        </div>

        {/* User Card inside Drawer */}
        {user ? (
          <div className="px-5 py-3.5 bg-slate-50 border-b border-neutral-200/80 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#1d4ed8] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
              {initials || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 truncate">{studentName}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
            <div className="w-2.5 h-2.5 rounded-full bg-status-mint animate-pulse shrink-0" title="Online" />
          </div>
        ) : (
          <div className="px-5 py-3.5 bg-slate-50 border-b border-neutral-200/80 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-900">New to EdWorld?</p>
              <p className="text-[11px] text-slate-500">Unlock courses, DSA &amp; mock interviews</p>
            </div>
            <Link
              href="/signup"
              onClick={() => setIsRightDrawerOpen(false)}
              className="px-3 py-1.5 rounded-xl bg-[#1d4ed8] text-white font-bold text-xs hover:bg-[#1e40af] shadow-xs transition-colors shrink-0"
            >
              Sign Up
            </Link>
          </div>
        )}

        {/* Scrollable Navigation Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
          {/* Quick Myra Trigger Card */}
          {!user && (
            <div className="lg:hidden">
              <button
                type="button"
                onClick={handleOpenMyra}
                className="w-full text-left p-3.5 rounded-2xl bg-neutral-100 border border-neutral-200 hover:border-[#1d4ed8]/40 transition-all flex items-center gap-3 cursor-pointer group shadow-xs"
              >
                <div className="w-9 h-9 rounded-xl bg-[#1d4ed8] flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <span>Ask Myra</span>
                  </div>
                  <div className="text-[11px] text-slate-500">Get help with study or career questions</div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1d4ed8] group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          )}


          {/* Group 1: Core Learning & Practice */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-2">
              Core Learning &amp; Practice
            </h4>
            <div className="space-y-1">
              {learningItems.filter(matchesTool).map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsRightDrawerOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                      isActive
                        ? "bg-blue-100 text-blue-900 font-bold"
                        : "text-slate-900 hover:bg-blue-50"
                    )}
                  >
                    <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-[#1d4ed8] group-hover:scale-105 transition-all shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Group 2: Career OS & Opportunities */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-2">
              Career OS &amp; Opportunities
            </h4>
            <div className="space-y-1">
              {careerItems.filter(matchesTool).map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsRightDrawerOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                      isActive
                        ? "bg-blue-100 text-blue-900 font-bold"
                        : "text-slate-900 hover:bg-blue-50"
                    )}
                  >
                    <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-[#1d4ed8] group-hover:scale-105 transition-all shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Group 3: Community & Collaboration */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-2">
              Community &amp; Projects
            </h4>
            <div className="space-y-1">
              {communityItems.filter(matchesTool).map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsRightDrawerOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                      isActive
                        ? "bg-blue-100 text-blue-900 font-bold"
                        : "text-slate-900 hover:bg-blue-50"
                    )}
                  >
                    <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-status-mint group-hover:scale-105 transition-all shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                    </div>
                  </Link>
                );
              })}

              {/* Direct Messages */}
              <Link
                href="/messages"
                onClick={() => setIsRightDrawerOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all group",
                  pathname === "/messages"
                    ? "bg-blue-100 text-blue-900 font-bold"
                    : "text-slate-900 hover:bg-blue-50"
                )}
              >
                <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-[#1d4ed8] group-hover:scale-105 transition-all shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold truncate">Messages &amp; Chats</div>
                  <div className="text-[11px] text-slate-500 truncate">Peer connections and mentor inbox</div>
                </div>
              </Link>

              {/* Student Record */}
              <Link
                href="/student-record"
                onClick={() => setIsRightDrawerOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all group",
                  pathname === "/student-record"
                    ? "bg-blue-100 text-blue-900 font-bold"
                    : "text-slate-900 hover:bg-blue-50"
                )}
              >
                <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-amber-500 group-hover:scale-105 transition-all shrink-0">
                  <FileCheck className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold truncate">Student Record</div>
                  <div className="text-[11px] text-slate-500 truncate">Private marks, certs &amp; academic files</div>
                </div>
              </Link>

              {/* Ambassador Program */}
              <Link
                href="/ambassador"
                onClick={() => setIsRightDrawerOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all group",
                  pathname === "/ambassador"
                    ? "bg-blue-100 text-blue-900 font-bold"
                    : "text-slate-900 hover:bg-blue-50"
                )}
              >
                <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-indigo-500 group-hover:scale-105 transition-all shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold truncate">Campus Ambassador</div>
                  <div className="text-[11px] text-slate-500 truncate">Apply to lead EdWorld at your college</div>
                </div>
              </Link>
            </div>
          </div>

          {/* Group 4: Account & Preferences */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-2">
              Account &amp; Preferences
            </h4>
            <div className="space-y-1">
              <Link
                href="/profile"
                onClick={() => setIsRightDrawerOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-black hover:bg-neutral-100 transition-all group"
              >
                <div className="w-8 h-8 rounded-xl bg-white border border-neutral-200/80 shadow-2xs flex items-center justify-center text-slate-600 group-hover:scale-105 transition-all shrink-0">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold">Profile &amp; Settings</div>
                  <div className="text-[11px] text-slate-500">Target role, education &amp; preferences</div>
                </div>
              </Link>

              {/* Conditional Role-Based Staff/Admin Destination */}
              {user && ((profile as any)?.is_admin || (profile as any)?.role === "ADMIN" || (profile as any)?.role === "SUPER_ADMIN" || (profile as any)?.role === "FOUNDER" || (user as any)?.role === "ADMIN") && (
                <Link
                  href="/admin"
                  onClick={() => setIsRightDrawerOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-2xl text-black hover:bg-neutral-100 transition-all group"
                >
                  <div className="w-8 h-8 rounded-xl bg-slate-900 shadow-2xs flex items-center justify-center text-white group-hover:scale-105 transition-all shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold">Admin Review Queue</div>
                    <div className="text-[11px] text-slate-500">Staff operations &amp; platform audit</div>
                  </div>
                </Link>
              )}
            </div>
          </div>

          {/* Group 5: Help & Platform Policies (Available in drawer for mobile where footer is hidden) */}
          <div className="space-y-1.5 pt-2 border-t border-blue-100">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-2">
              Help &amp; Legal
            </h4>
            <div className="grid grid-cols-3 gap-2 px-1">
              <Link
                href="/about"
                onClick={() => setIsRightDrawerOpen(false)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-neutral-100 text-[11px] font-medium text-slate-600 text-center"
              >
                About
              </Link>
              <Link
                href="/privacy"
                onClick={() => setIsRightDrawerOpen(false)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-neutral-100 text-[11px] font-medium text-slate-600 text-center"
              >
                Privacy
              </Link>
              <Link
                href="/terms"
                onClick={() => setIsRightDrawerOpen(false)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-neutral-100 text-[11px] font-medium text-slate-600 text-center"
              >
                Terms
              </Link>
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="shrink-0 space-y-3 border-t border-blue-100 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {user ? (
            <button
              type="button"
              onClick={async () => {
                setIsRightDrawerOpen(false);
                await logout();
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-2xl text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer touch-target"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out of EdWorld</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/login"
                onClick={() => setIsRightDrawerOpen(false)}
                className="flex items-center justify-center px-3 py-2 min-h-[44px] rounded-2xl text-xs font-semibold text-black bg-white border border-neutral-200 hover:bg-slate-50 transition-colors touch-target"
              >
                Log In
              </Link>
              <Link
                href="/signup"
                onClick={() => setIsRightDrawerOpen(false)}
                className="flex items-center justify-center px-3 py-2 min-h-[44px] rounded-2xl text-xs font-bold text-white bg-[#1d4ed8] hover:bg-[#1e40af] shadow-xs transition-colors touch-target"
              >
                Join Now
              </Link>
            </div>
          )}

          <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
            <span>EdWorld Co. • DPDP 2023 Compliant</span>
          </div>
        </div>
      </aside>
    </>
  );
}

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

export default function ModernEdworldNavbar({ sidebarVisible = false }: { sidebarVisible?: boolean }) {
  const pathname = usePathname();
  const { user, profile, logout } = useAuth();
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
      const isPhoneLayout = window.matchMedia("(max-width: 1023px)").matches;
      const target = isPhoneLayout ? closeButtonRef.current : searchInputRef.current ?? closeButtonRef.current;
      target?.focus();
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
    { href: "/myra", label: "Myra personal agent", icon: LayoutDashboard, desc: "Your study, career and project tasks" },
    { href: "/freelance", label: "EdGig · Freelance", icon: LayoutDashboard, desc: "Post a requirement or find work" },
    { href: "/learn", label: "EdLearn courses", icon: BookOpen, desc: "CS tracks & verified certs" },
    { href: "/dsa", label: "DSA practice", icon: Code2, desc: "1,000+ algorithmic challenges" },
    { href: "/daily", label: "Daily Challenge", icon: Zap, desc: "Practice with a new challenge" },
    { href: "/projects", label: "Project Studio", icon: Layers, desc: "Engineering problem briefs" },
  ];

  const careerItems = [
    { href: "/career/evidence", label: "Career evidence", icon: FileCheck, desc: "project portfolio contributions" },
    { href: "/profile/applied", label: "My applications", icon: FileCheck, desc: "Track applications and registrations" },
    { href: "/career", label: "Career workspace", icon: Compass, desc: "Career planning and preparation" },
    { href: "/career/roadmap", label: "Career roadmap", icon: Compass, desc: "1, 3, & 5-year trajectories" },
    { href: "/interviews", label: "Mock interviews", icon: Video, desc: "Practise by role" },
    { href: "/resumes", label: "ATS résumé", icon: FileText, desc: "Build and export" },
    { href: "/ed-thon", label: "EdThon", icon: Trophy, desc: "EdWorld hackathons and team registration" },
    { href: "/hackathons", label: "Hackathons", icon: Code2, desc: "Open online and in-person events" },
    { href: "/jobs", label: "Jobs", icon: Briefcase, desc: "Open roles and employer application links" },
    { href: "/internships", label: "Internships", icon: Briefcase, desc: "Internship openings and employer application links" },
  ];

  const communityItems = [
    { href: "/messages", label: "Messages", icon: MessageSquare, desc: "chats mentor inbox" },
    { href: "/ambassador", label: "Campus ambassador", icon: Award, desc: "college program" },
    { href: "/edmail", label: "EdMail", icon: FileCheck, desc: "Inbox and sent mail" },
    { href: "/events", label: "Events", icon: Trophy, desc: "Upcoming events" },
    { href: "/leaderboard", label: "Leaderboard", icon: Trophy, desc: "See student rankings" },
    { href: "/squads", label: "Study Squads", icon: Users, desc: "Study with other students" },
    { href: "/edbuild", label: "EdBuild Squads", icon: Users, desc: "Build with a team" },
    { href: "/network", label: "Network", icon: Users, desc: "Connect with peers & mentors" },
  ];

  const accountItems = [
    { href: "/profile", label: "Profile & settings", icon: UserIcon, desc: "education preferences account" },
    { href: "/student-record", label: "Student record", icon: FileCheck, desc: "marks certificates academic files" },
    ...(user && ((profile as any)?.is_admin || (profile as any)?.role === "ADMIN" || (profile as any)?.role === "SUPER_ADMIN" || (profile as any)?.role === "FOUNDER" || (user as any)?.role === "ADMIN") ? [{ href: "/admin", label: "Admin Review Queue", icon: ShieldCheck, desc: "Staff operations audit" }] : []),
  ];
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const search = normalize(toolQuery.trim());
  const matchesTool = (item: (typeof learningItems)[number]) =>
    normalize([item.label, item.desc, item.href].join(" ")).includes(search);
  const groups = [
    { title: "Learning", items: learningItems },
    { title: "Career", items: careerItems },
    { title: "Community", items: communityItems },
    { title: "Account", items: accountItems },
  ].map(group => ({ ...group, items: group.items.filter(matchesTool) })).filter(group => group.items.length);
  const hasToolMatches = groups.length > 0;

  useEffect(() => {
    if (!isRightDrawerOpen) setToolQuery("");
  }, [isRightDrawerOpen]);

  return (
    <>
      <header
        className={cn(
          "student-app-header w-full select-none border-b border-[var(--border)] bg-background/95 backdrop-blur-md text-[var(--foreground)]",
          "min-h-14 px-4 sm:px-8 flex items-center"
        )}
      >
        <div className="flex w-full items-center justify-between gap-2 lg:justify-end">
          <Link href={user ? "/dashboard" : "/"} aria-label="EdWorld Co. home" className="relative isolate inline-flex min-h-11 shrink-0 items-center px-1 lg:hidden">
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-1 -z-10 h-4 rounded-full bg-brand-wash/40 blur-md" />
            <Image src="/images/edworld-mark.png" alt="" width={32} height={32} className="rounded-lg bg-black border border-border/40" />
          </Link>


          {/* Right: Notifications & Auth/Menu */}
          <div className="flex items-center gap-2 shrink-0">

            {user && <button aria-label="Ask Myra" onClick={handleOpenMyra} className="flex min-h-11 items-center gap-2 px-1 hover:underline">
              <Image src="/images/myra-dashboard.jpg" alt="" width={32} height={32} className="size-8 rounded-full object-cover" />
              <span className="hidden sm:inline">Myra</span>
            </button>}
            {user && <RoleScopedNotifications />}

            {/* User Auth States */}
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                  aria-label="Account menu"
                  aria-expanded={isProfileMenuOpen}
                  className="inline-flex items-center gap-1.5 px-2 py-1.5 min-h-11 text-xs font-semibold text-brand hover:text-brand transition-colors touch-target"
                >
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-brand-wash to-brand-wash text-foreground flex items-center justify-center font-extrabold text-[10px] shadow-[0_0_12px_rgba(15,107,91,0.45)]">
                    {initials || "U"}
                  </div>
                  <span className="hidden xl:inline max-w-[90px] truncate text-brand font-bold">{studentName}</span>
                  <ChevronDown className="w-3 h-3 text-brand" />
                </button>

                {isProfileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-background text-brand p-1.5 animate-in fade-in zoom-in-95 duration-150 z-50 shadow-[0_12px_32px_rgba(0,0,0,0.75)] border border-border rounded-2xl">
                    <div className="px-4 py-2 border-b border-blue-100">
                      <p className="text-xs font-bold text-slate-900 truncate">{studentName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                    </div>

                    <Link
                      href="/dashboard"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-black hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-brand" />
                      <span>Dashboard</span>
                    </Link>

                    <Link
                      href="/profile"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-black hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-brand" />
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
                  className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 min-h-[44px] rounded-full text-xs font-bold transition-all shadow-sm bg-brand hover:bg-brand text-white touch-target"
                >
                  <span>Join</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsRightDrawerOpen(!isRightDrawerOpen)}
              className={cn(
                "inline-flex lg:hidden p-2 sm:px-3 sm:py-1.5 min-h-[44px] min-w-[44px] rounded-md text-brand bg-background transition-colors cursor-pointer items-center justify-center gap-1.5 touch-target",
                isRightDrawerOpen
                  ? "border-border text-brand"
                  : "border-border hover:bg-background"
              )}
              aria-label="Open navigation menu"
              aria-expanded={isRightDrawerOpen}
            >
              <Menu className="size-6" />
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
        role="dialog"
        aria-modal={isRightDrawerOpen || undefined}
        aria-labelledby="student-menu-title"
        aria-hidden={!isRightDrawerOpen}
        className={cn(
          "student-menu-sheet fixed z-50 flex w-full flex-col bg-white shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none lg:inset-y-0 lg:right-0 lg:w-96 lg:border-l lg:border-neutral-200 select-none",
          isRightDrawerOpen ? "translate-y-0 lg:translate-x-0" : "invisible translate-y-full pointer-events-none lg:translate-x-full lg:translate-y-0"
        )}
      >
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-blue-100 bg-white px-5 py-3">
          <h2 id="student-menu-title" className="text-base font-semibold text-black">Browse tools</h2>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setIsRightDrawerOpen(false)}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-neutral-100 border border-neutral-200/80 transition-colors cursor-pointer touch-target focus-visible:ring-2 focus-visible:ring-brand"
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
              placeholder="Search tools"
              className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent text-base text-slate-950 focus:outline-none sm:text-sm"
            />
          </div>
          {search && !hasToolMatches && <p role="status" className="mt-2 text-sm text-slate-600">No tools match that search.</p>}
        </div>

        {/* Scrollable Navigation Body */}
        <div className="student-menu-scroll min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4">
          {groups.map(({ title, items }) => (
            <section key={title}>
              <h4 className="px-3 mb-1 text-sm font-semibold text-[var(--text-muted)]">{title}</h4>
              <div className="student-tool-list">
                {items.map(({ href, icon: Icon, label }) => (
                  <Link key={href} href={href} onClick={() => setIsRightDrawerOpen(false)}
                    aria-current={pathname === href ? "page" : undefined}
                    className="flex min-h-12 items-center gap-3 rounded-lg px-3 py-2 text-base font-medium">
                    <Icon size={20} className="shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                ))}
              </div>
            </section>
          ))}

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
        <div className="student-menu-footer shrink-0 space-y-3 border-t border-blue-100 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
                className="flex items-center justify-center px-3 py-2 min-h-[44px] rounded-2xl text-xs font-bold text-white bg-brand hover:bg-brand shadow-xs transition-colors touch-target"
              >
                Join Now
              </Link>
            </div>
          )}


        </div>
      </aside>
    </>
  );
}

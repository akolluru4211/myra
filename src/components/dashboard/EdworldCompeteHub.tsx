"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Compass,
  FolderGit2,
  Hammer,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";

const COMPETE_PILLARS = [
  {
    id: "peer-discovery",
    title: "Find teammates",
    description: "Find teammates and builders by verified projects, stacks, and QR connect.",
    href: "/network",
    cta: "Discover Peers",
    icon: Users,
  },
  {
    id: "continuous-execution",
    title: "Team projects",
    description: "Keep building beyond one-off hackathons with weekly EdBuild cohorts.",
    href: "/edbuild",
    cta: "Open EdBuild",
    icon: Hammer,
  },
  {
    id: "evidence-before-applying",
    title: "Your work samples",
    description: "Attach verified GitHub, project, and assessment proof to every application.",
    href: "/career/evidence",
    cta: "View Evidence",
    icon: ShieldCheck,
  },
  {
    id: "skills-in-team",
    title: "Applying Skills in a Team",
    description: "Turn courses and DSA drills into collaborative real-world deliverables.",
    href: "/learn",
    cta: "Start Learning",
    icon: Compass,
  },
  {
    id: "guided-milestones",
    title: "Guided Team Formation & Milestones",
    description: "Structured project studios, milestone rubrics, and repo verification.",
    href: "/projects",
    cta: "Open Projects",
    icon: FolderGit2,
  },
  {
    id: "project-context-ai",
    title: "Project-Context AI Guidance",
    description: "Career guidance grounded in your resume, GitHub, LeetCode, and career goals.",
    href: "/career",
    cta: "Open Copilot",
    icon: Bot,
  },
  {
    id: "structured-accountability",
    title: "Structured Accountability & Evidence",
    description: "Study squads with group streaks, check-ins, and verified outcomes.",
    href: "/squads",
    cta: "Join Squads",
    icon: MessageSquare,
  },
];

export default function EdworldCompeteHub({ compact = false }: { compact?: boolean }) {
  return (
    <section
      className={
        compact
          ? "w-full min-w-0 overflow-hidden rounded-3xl border border-border/30 bg-background p-4 space-y-3"
          : "w-full min-w-0 rounded-3xl border border-blue-100 bg-white p-6 space-y-4 shadow-xs"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <span
            className={
              compact
                ? "text-[10px] font-mono uppercase tracking-wider text-brand font-bold"
                : "text-[11px] font-mono uppercase tracking-wider text-brand font-bold"
            }
          >
            EdWorld Execution Advantage
          </span>
          <h2
            className={
              compact
                ? "text-sm font-extrabold text-brand"
                : "text-lg font-black font-display text-slate-900"
            }
          >
            Where EdWorld Competes &amp; Delivers
          </h2>
        </div>
        <Link
          href="/jobs"
          className={
            compact
              ? "text-[11px] font-bold text-brand inline-flex items-center gap-1"
              : "text-xs font-bold text-brand hover:underline inline-flex items-center gap-1"
          }
        >
          <span>Explore Jobs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className={compact ? "grid grid-cols-1 gap-2.5" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"}>
        {COMPETE_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              className={
                compact
                  ? "w-full min-w-0 rounded-2xl bg-background border border-border hover:border-border/60 p-3 flex items-center justify-between gap-2 transition-colors"
                  : "rounded-2xl bg-background border border-slate-200/80 hover:border-blue-300 hover:bg-white p-4 flex flex-col justify-between gap-3 transition-all group"
              }
            >
              <div className="flex items-start gap-3 min-w-0 flex-1 overflow-hidden">
                <div
                  className={
                    compact
                      ? "w-8 h-8 rounded-xl bg-background text-brand flex items-center justify-center shrink-0"
                      : "w-9 h-9 rounded-xl bg-background text-brand flex items-center justify-center shrink-0"
                  }
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">

                  <h3
                    className={
                      compact
                        ? "text-xs font-bold text-brand break-words"
                        : "text-sm font-bold text-slate-900 group-hover:text-brand transition-colors"
                    }
                  >
                    {item.title}
                  </h3>
                  {!compact && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.description}</p>
                  )}
                </div>
              </div>

              <span
                className={
                  compact
                    ? "text-[11px] font-bold text-brand inline-flex items-center gap-1 shrink-0"
                    : "text-xs font-bold text-brand inline-flex items-center gap-1"
                }
              >
                <span>{item.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  CreditCard,
  Loader2,
  Users,
} from "lucide-react";
import EdworldCompeteHub from "@/components/dashboard/EdworldCompeteHub";

interface MobileHubData {
  courses: Array<{ slug: string; title: string; category?: string }>;
  applications: Array<{ id: string; company_name: string; job_title: string; status: string }>;
  myGroups: Array<{ id: string; name: string; status?: string }>;
  events: Array<{ id: string; title: string; registration_deadline?: string; is_saved?: boolean }>;
  notifications: Array<{ id: string; title: string; message: string; read?: boolean }>;
  billing: {
    plan: string;
    status: string;
    expiryDayLabel?: string | null;
    daysRemaining?: number | null;
    isExpiringSoon?: boolean;
    lastPayment?: { amount_inr: number; payment_id: string; status: string; created_at: string } | null;
  } | null;
}

export default function MobileGrowthHub() {
  const [data, setData] = useState<MobileHubData>({
    courses: [],
    applications: [],
    myGroups: [],
    events: [],
    notifications: [],
    billing: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [coursesRes, appsRes, groupsRes, eventsRes, billingRes, notifRes] = await Promise.allSettled([
          fetch("/api/learn/courses", { credentials: "include" }),
          fetch("/api/career/applications", { credentials: "include" }),
          fetch("/api/edbuild/groups", { credentials: "include" }),
          fetch("/api/events", { credentials: "include" }),
          fetch("/api/billing/status", { credentials: "include" }),
          fetch("/api/student-notifications", { credentials: "include" }),
        ]);

        const next: MobileHubData = {
          courses: [],
          applications: [],
          myGroups: [],
          events: [],
          notifications: [],
          billing: null,
        };

        if (coursesRes.status === "fulfilled" && coursesRes.value.ok) {
          const j = await coursesRes.value.json().catch(() => ({}));
          next.courses = (j.courses || []).slice(0, 3);
        }
        if (appsRes.status === "fulfilled" && appsRes.value.ok) {
          const j = await appsRes.value.json().catch(() => ({}));
          next.applications = (j.applications || []).slice(0, 3);
        }
        if (groupsRes.status === "fulfilled" && groupsRes.value.ok) {
          const j = await groupsRes.value.json().catch(() => ({}));
          next.myGroups = (j.myGroups || []).slice(0, 3);
        }
        if (eventsRes.status === "fulfilled" && eventsRes.value.ok) {
          const j = await eventsRes.value.json().catch(() => ({}));
          const allEvents = j.events || [];
          const saved = allEvents.filter((e: any) => e.is_saved);
          next.events = (saved.length > 0 ? saved : allEvents).slice(0, 3);
        }
        if (billingRes.status === "fulfilled" && billingRes.value.ok) {
          const j = await billingRes.value.json().catch(() => ({}));
          if (j.success) {
            next.billing = {
              plan: j.subscription?.plan || "free",
              status: j.subscription?.status || "active",
              expiryDayLabel: j.expiry?.expiryDayLabel || null,
              daysRemaining: j.expiry?.daysRemaining ?? null,
              isExpiringSoon: Boolean(j.expiry?.isExpiringSoon),
              lastPayment: j.paymentHistory?.[0] || null,
            };
          }
        }
        if (notifRes.status === "fulfilled" && notifRes.value.ok) {
          const j = await notifRes.value.json().catch(() => ({}));
          next.notifications = (j.notifications || []).slice(0, 3);
        }

        if (active) setData(next);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#39352c] bg-[#151515] p-5 flex items-center gap-2 text-xs text-[#c2a878]">
        <Loader2 className="w-4 h-4 animate-spin text-[#e7bf61]" />
        <span>Loading your courses, applications, registrations &amp; payment status...</span>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-4 overflow-hidden">
      {/* 1. Payment & Subscription Check */}
      <section className="rounded-3xl border border-[#e7bf61]/35 bg-[#151515] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#fae3a3]">
            <CreditCard className="w-4 h-4 text-[#e7bf61]" />
            <span>Payment &amp; Plan Check</span>
          </div>
          <Link
            href="/settings/billing"
            className="text-[11px] font-bold text-[#e7bf61] inline-flex items-center gap-1"
          >
            <span>Check / Pay</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="rounded-2xl bg-[#0e0e0e] border border-[#39352c] p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[#c2a878]">Current Plan</span>
            <span className="font-extrabold text-[#fae3a3] uppercase">
              {data.billing?.plan || "free"} ({data.billing?.status || "active"})
            </span>
          </div>
          {data.billing?.expiryDayLabel && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#c2a878]">Expires</span>
              <span className={data.billing.isExpiringSoon ? "text-amber-300 font-bold" : "text-[#f3d58e]"}>
                {data.billing.expiryDayLabel}
                {data.billing.daysRemaining !== null ? ` (${data.billing.daysRemaining}d left)` : ""}
              </span>
            </div>
          )}
          {data.billing?.lastPayment && (
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#39352c]/60">
              <span className="text-[#c2a878]">Last Payment</span>
              <span className="text-emerald-300 font-mono">
                ₹{data.billing.lastPayment.amount_inr} · {data.billing.lastPayment.status}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 2. Learning Courses */}
      <section className="rounded-3xl border border-[#39352c] bg-[#151515] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#fae3a3]">
            <BookOpen className="w-4 h-4 text-[#e7bf61]" />
            <span>Learning Courses</span>
          </div>
          <Link href="/learn" className="text-[11px] font-bold text-[#e7bf61] inline-flex items-center gap-1">
            <span>Open</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        {data.courses.length === 0 ? (
          <p className="text-xs text-[#c2a878]">No courses loaded yet. Tap Open to browse EdLearn.</p>
        ) : (
          <div className="space-y-2">
            {data.courses.map((c) => (
              <Link
                key={c.slug}
                href={`/learn/${c.slug}`}
                className="w-full min-w-0 flex items-center justify-between gap-2 rounded-2xl bg-[#0e0e0e] border border-[#39352c] px-3 py-2 text-xs hover:border-[#e7bf61]/50"
              >
                <span className="min-w-0 flex-1 font-semibold text-[#f3d58e] truncate">{c.title}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#c2a878] shrink-0" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 3. Applications Applied */}
      <section className="rounded-3xl border border-[#39352c] bg-[#151515] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#fae3a3]">
            <Briefcase className="w-4 h-4 text-[#e7bf61]" />
            <span>Applications Applied</span>
          </div>
          <Link
            href="/career/applications"
            className="text-[11px] font-bold text-[#e7bf61] inline-flex items-center gap-1"
          >
            <span>Track</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        {data.applications.length === 0 ? (
          <p className="text-xs text-[#c2a878]">No job applications yet. Explore roles in Jobs.</p>
        ) : (
          <div className="space-y-2">
            {data.applications.map((app) => (
              <div
                key={app.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#0e0e0e] border border-[#39352c] px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#f3d58e] truncate">{app.job_title}</p>
                  <p className="text-[11px] text-[#c2a878] truncate">{app.company_name}</p>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#2b2416] text-[#fae3a3] border border-[#e7bf61]/30 shrink-0">
                  {app.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Registered Teams & Events */}
      <section className="rounded-3xl border border-[#39352c] bg-[#151515] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#fae3a3]">
            <Users className="w-4 h-4 text-[#e7bf61]" />
            <span>Registered Teams &amp; Events</span>
          </div>
          <Link href="/events" className="text-[11px] font-bold text-[#e7bf61] inline-flex items-center gap-1">
            <span>View</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        {data.myGroups.length === 0 && data.events.length === 0 ? (
          <p className="text-xs text-[#c2a878]">No registered teams or events yet.</p>
        ) : (
          <div className="space-y-2">
            {data.myGroups.map((g) => (
              <Link
                key={g.id}
                href={`/edbuild/${g.id}`}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#0e0e0e] border border-[#39352c] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-[#f3d58e] truncate flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {g.name}
                </span>
                <span className="text-[10px] font-mono text-[#c2a878] uppercase shrink-0">Team</span>
              </Link>
            ))}
            {data.events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#0e0e0e] border border-[#39352c] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-[#f3d58e] truncate flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#e7bf61] shrink-0" />
                  {ev.title}
                </span>
                <span className="text-[10px] font-mono text-[#c2a878] uppercase shrink-0">
                  {ev.is_saved ? "Registered" : "Event"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Notifications */}
      <section className="rounded-3xl border border-[#e7bf61]/30 bg-[#151515] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#fae3a3]">
            <Bell className="w-4 h-4 text-[#e7bf61]" />
            <span>Notifications</span>
          </div>
          <Link href="/settings/alerts" className="text-[11px] font-bold text-[#e7bf61] inline-flex items-center gap-1">
            <span>Alerts</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        {data.notifications.length === 0 ? (
          <p className="text-xs text-[#c2a878]">You&apos;re all caught up — no new alerts.</p>
        ) : (
          <div className="space-y-1.5">
            {data.notifications.map((n) => (
              <div key={n.id} className="rounded-2xl bg-[#0e0e0e] border border-[#39352c] px-3 py-2 text-xs">
                <p className="font-semibold text-[#f3d58e] truncate">{n.title}</p>
                <p className="text-[11px] text-[#c2a878] line-clamp-2">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Clickable EdWorld Competitive Features */}
      <EdworldCompeteHub compact />
    </div>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

interface TimetableSlot {
  id: string;
  timeOfDay: "Morning" | "Afternoon" | "Evening" | "Night";
  duration: string;
  title: string;
  category: "Core Concept" | "Coding & DSA" | "Aptitude" | "Interview Drill" | "Project Work";
  description: string;
  actionLabel: string;
  actionHref: string;
  recommendedFocus: string;
}

export default function PersonalizedTimetableWidget() {
  const { user, profile } = useAuth();
  const [dailyHours, setDailyHours] = useState<number>(3);
  const [completedSlots, setCompletedSlots] = useState<Record<string, boolean>>({});
  const [isMounted, setIsMounted] = useState(false);

  // Today's date string for local storage key
  const todayKey = new Date().toISOString().split("T")[0];

  useEffect(() => {
    setIsMounted(true);
    try {
      const saved = localStorage.getItem(`edworld_timetable_${todayKey}`);
      if (saved) {
        setCompletedSlots(JSON.parse(saved));
      }
      const savedHours = localStorage.getItem("edworld_study_hours");
      if (savedHours && [2,3,4.5].includes(Number(savedHours))) {
        setDailyHours(Number(savedHours));
      }
    } catch (e) {
      // Ignore local storage error
    }
  }, [todayKey]);

  const toggleSlot = (id: string) => {
    setCompletedSlots((prev) => {
      const updated = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(`edworld_timetable_${todayKey}`, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  const handleHoursChange = (hours: number) => {
    setDailyHours(hours);
    try {
      localStorage.setItem("edworld_study_hours", hours.toString());
    } catch (e) {}
  };

  const handleResetChecklist = () => {
    setCompletedSlots({});
    try {
      localStorage.removeItem(`edworld_timetable_${todayKey}`);
    } catch (e) {}
  };

  // Derive academic profile signals
  const cgpaRaw = (profile as any)?.cgpa || (user as any)?.cgpa;
  const numericCgpa = typeof cgpaRaw === "number" ? cgpaRaw : parseFloat(cgpaRaw) || 8.0;
  const targetRole = profile?.targetRole || "Software Development Engineer";
  const gradeLevel = profile?.gradeLevel || user?.gradeLevel || "College";

  // Generate slots tailored to CGPA & daily hours
  const generateSlots = (): TimetableSlot[] => {
    const isAdvanced = numericCgpa >= 8.5;
    const isIntermediate = numericCgpa >= 7.0 && numericCgpa < 8.5;

    if (dailyHours <= 2) {
      return [
        {
          id: "slot-1",
          timeOfDay: "Morning",
          duration: "60 mins",
          title: isAdvanced ? "Dynamic Programming Memoization" : "Binary Search & Array Pointers",
          category: "Coding & DSA",
          description: "High-frequency problem solving and asymptotic optimization.",
          actionLabel: "Launch IDE Drill",
          actionHref: "/dsa",
          recommendedFocus: "Pattern Recognition",
        },
        {
          id: "slot-2",
          timeOfDay: "Evening",
          duration: "60 mins",
          title: "Speed and probability",
          category: "Aptitude",
          description: "Time & work, permutations, and quick mental math elimination.",
          actionLabel: "Start Daily Drill",
          actionHref: "/daily",
          recommendedFocus: "Accuracy & Speed",
        },
      ];
    }

    if (dailyHours <= 3.5) {
      return [
        {
          id: "slot-1",
          timeOfDay: "Morning",
          duration: "60 mins",
          title: isAdvanced ? "Tree Traversals & Graph BFS/DFS" : "Two-Pointer & Sliding Window Arrays",
          category: "Coding & DSA",
          description: "Practice algorithmic edge cases and state mutation patterns.",
          actionLabel: "Launch IDE Drill",
          actionHref: "/dsa",
          recommendedFocus: "Algorithmic Invariants",
        },
        {
          id: "slot-2",
          timeOfDay: "Afternoon",
          duration: "60 mins",
          title: "Speed, distance and work",
          category: "Aptitude",
          description: "Solve 10 targeted multiple-choice speed problems with timed feedback.",
          actionLabel: "Practice Questions",
          actionHref: "/daily",
          recommendedFocus: "Formula Retention",
        },
        {
          id: "slot-3",
          timeOfDay: "Evening",
          duration: "60 mins",
          title: "Practice a STAR interview answer",
          category: "Interview Drill",
          description: "Structure a 3-minute answer explaining technical trade-offs using STAR.",
          actionLabel: "Start Voice Studio",
          actionHref: "/interviews",
          recommendedFocus: "Clarity & Executive Presence",
        },
      ];
    }

    // > 3.5 hours (e.g. 4.5h)
    return [
      {
        id: "slot-1",
        timeOfDay: "Morning",
        duration: "90 mins",
        title: isAdvanced ? "Advanced Graph DP & Topological Sort" : "Binary Tree Depth & LCA",
        category: "Coding & DSA",
        description: "Deep algorithmic problem solving with full test case passes.",
        actionLabel: "Launch IDE Drill",
        actionHref: "/dsa",
        recommendedFocus: "Optimal Complexity",
      },
      {
        id: "slot-2",
        timeOfDay: "Afternoon",
        duration: "90 mins",
        title: "Database normalization and indexing",
        category: "Core Concept",
        description: "B-Tree lookups, ACID guarantees, and composite key optimization.",
        actionLabel: "Read System Guide",
        actionHref: "/learn",
        recommendedFocus: "System Foundations",
      },
      {
        id: "slot-3",
        timeOfDay: "Evening",
        duration: "90 mins",
        title: "Aptitude practice",
        category: "Aptitude",
        description: "Comprehensive multi-section exam prep matching campus screening rounds.",
        actionLabel: "Take Timed Test",
        actionHref: "/daily",
        recommendedFocus: "Exam Stamina",
      },
    ];
  };

  // Different plans contain different tasks. Keep the original key for the default plan.
  const slots = generateSlots().map(slot => ({
    ...slot,
    id: dailyHours === 3 ? slot.id : dailyHours + "h-" + slot.id,
  }));
  const completedCount = slots.filter((s) => isMounted && !!completedSlots[s.id]).length;
  const progressPct = slots.length > 0 ? Math.round((completedCount / slots.length) * 100) : 0;

  return (
    <section className="study-agenda" aria-label="Today's timetable">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2>Today’s plan</h2>{isMounted && <small>{new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</small>}</div>
        <label className="inline-flex items-center gap-2">Study time
          <select value={dailyHours} onChange={e=>handleHoursChange(Number(e.target.value))} className="rounded-lg border border-[var(--border)] px-2">
            {[2, 3, 4.5].map(hrs=><option key={hrs} value={hrs}>{hrs} h</option>)}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-3 py-4">
        <progress className="min-w-0 flex-1" aria-label="Study progress" max={100} value={progressPct}/>
        <span aria-live="polite">{completedCount} of {slots.length} done</span>
      </div>
      <ol>
        {slots.map(slot=><li key={slot.id}>
          <label className="flex items-center justify-center">
            <input type="checkbox" checked={!!completedSlots[slot.id]} onChange={()=>toggleSlot(slot.id)} aria-label={"Complete "+slot.title}/>
          </label>
          <Link href={slot.actionHref}>
            <span><small>{slot.timeOfDay} · {slot.duration}</small>{slot.title}</span>
            <ArrowRight size={18} aria-hidden="true"/>
          </Link>
        </li>)}
      </ol>
      {completedCount>0 && <button onClick={handleResetChecklist} className="underline text-sm">Reset checklist</button>}
    </section>
  );
}

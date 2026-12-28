"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { 
  Building2, 
  ArrowLeft, 
  Video, 
  FileText, 
  Sparkles, 
  Users, 
  ArrowRight,
  Target,
  CheckCircle2,
  AlertCircle
} from "lucide-react";

export const dynamic = "force-dynamic";

export default function UnifiedInterviewPrepPage() {
  const { user } = useAuth();
  const isAdult = user?.ageBand === "18+";

  if (!isAdult && user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="card-quixel max-w-md p-8 text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-brand mx-auto" />
          <h2 className="text-xl font-black text-foreground">Career Track Feature</h2>
          <p className="text-sm text-foreground">The Interview Preparation Hub is exclusively available for Career Track accounts (18+).</p>
          <Link href="/dashboard" className="btn-quixel-primary inline-block">Return to Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <Link href="/dashboard" className="inline-flex items-center text-xs font-bold text-brand hover:underline mb-1">
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Dashboard
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-background text-brand flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-foreground">Unified Interview Preparation Workspace</h1>
              <p className="text-xs text-foreground">Connect Company Research, verified Interview Experiences, Mock Panel Simulations, and post-interview reflections.</p>
            </div>
          </div>
        </div>

        {/* Quick Launch Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {/* 1. Mock Panel Simulation */}
          <div className="card-quixel p-6 flex flex-col justify-between space-y-4 hover:border-border/40 transition-all">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-background text-brand flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-foreground">Mock Panel Interview</h3>
              <p className="text-xs text-foreground">
                Multi-persona simulation with Tech Lead, Engineering Director, and Culture Lead.
              </p>
            </div>
            <Link
              href="/interviews/panel"
              className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand text-white text-xs font-black flex items-center justify-between transition-all"
            >
              <span>Launch Panel Simulation</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* 2. Interview Experience Database */}
          <div className="card-quixel p-6 flex flex-col justify-between space-y-4 hover:border-border/40 transition-all">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-background text-brand flex items-center justify-center">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-foreground">Interview Experiences</h3>
              <p className="text-xs text-foreground">
                Review round-by-round debriefs and verified questions shared by peer candidates.
              </p>
            </div>
            <Link
              href="/interview-experiences"
              className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand text-white text-xs font-black flex items-center justify-between transition-all"
            >
              <span>Explore Debriefs</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* 3. Post-Interview Reflections */}
          <div className="card-quixel p-6 flex flex-col justify-between space-y-4 hover:border-border/40 transition-all">
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-background text-brand flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-foreground">Interview Reflections</h3>
              <p className="text-xs text-foreground">
                Document what went well and identify challenging question areas with AI assistance.
              </p>
            </div>
            <Link
              href="/interviews/reflection"
              className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand text-white text-xs font-black flex items-center justify-between transition-all"
            >
              <span>Log Reflection</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

        </div>

      </div>
    </div>
  );
}

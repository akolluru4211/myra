"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Fatal Root Boundary Error]:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-background flex items-center justify-center p-4 font-sans antialiased text-foreground">
        <div className="max-w-md w-full bg-white rounded-3xl border border-border shadow-2xl p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-background border border-border/20 text-brand flex items-center justify-center mx-auto shadow-sm">
            <AlertTriangle className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-700">
              System Recovery Boundary
            </span>
            <h1 className="text-2xl font-black text-foreground tracking-tight">
              Application Encountered an Error
            </h1>
            <p className="text-xs sm:text-sm text-foreground leading-relaxed">
              An unexpected system exception occurred. Your account data, interview scores, and saved drafts remain secure.
            </p>
          </div>

          {error?.message && (
            <div className="p-3 bg-background rounded-xl border border-border text-[11px] text-foreground font-mono overflow-x-auto text-left">
              {error.message}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={() => reset()}
              className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-background hover:bg-background text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Application</span>
            </button>

            <a
              href="/"
              className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-white hover:bg-slate-50 text-foreground font-bold text-xs border border-border flex items-center justify-center gap-2 transition-all hover:scale-105 active:scale-95"
            >
              <Home className="w-4 h-4 text-foreground" />
              <span>Go to Home</span>
            </a>
          </div>

        </div>
      </body>
    </html>
  );
}

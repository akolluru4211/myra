"use client";
import WorkspaceChoice from "../WorkspaceChoice";

import React from "react";
import Link from "next/link";
import Image from "next/image";

interface FigmaAuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
  activeTab: "login" | "signup" | "reset";
  onTabChange?: (tab: "login" | "signup") => void;
  signupHref?: string;
  loginHref?: string;
}

export default function FigmaAuthLayout({
  children,
  title,
  subtitle,
  activeTab,
  onTabChange,
  signupHref,
  loginHref,
}: FigmaAuthLayoutProps) {
  const renderTabButton = (tab: "login" | "signup", label: string, href: string) => {
    const isActive = activeTab === tab;
    const className = `flex-1 sm:flex-none text-center px-5 py-2 rounded-xl text-xs transition-all cursor-pointer ${
      isActive
        ? "bg-gradient-to-r from-brand-wash via-brand-wash to-brand-wash text-foreground font-extrabold shadow-[0_0_16px_rgba(15,107,91,0.35)]"
        : "bg-transparent text-foreground hover:text-foreground font-semibold"
    }`;

    if (onTabChange) {
      return (
        <button
          type="button"
          onClick={() => onTabChange(tab)}
          className={className}
        >
          {label}
        </button>
      );
    }

    return (
      <Link href={href} className={className}>
        {label}
      </Link>
    );
  };

  return (
    <div className="student-auth min-h-screen w-full bg-background text-brand font-sans selection:bg-brand-wash selection:text-white flex flex-col justify-center items-center px-4 py-5 sm:py-8 sm:px-8 relative overflow-hidden">
      {/* Subtle ambient gold glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[540px] h-[260px] rounded-full bg-brand-wash/10 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-background border border-border shadow-[0_0_40px_rgba(15,107,91,0.12)] p-6 sm:p-8 space-y-6 animate-in fade-in duration-200">
        {/* Top Brand Logo + Sign In / Sign Up Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-black flex items-center justify-center border border-border/50 shadow-[0_0_14px_rgba(15,107,91,0.25)] group-hover:scale-105 transition-transform shrink-0">
              <Image
                src="/images/edworld-mark.png"
                alt="Edworld Co. Logo"
                width={40}
                height={40}
                className="w-full h-full object-cover bg-black"
                priority
              />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-black text-lg text-brand tracking-tight">
                  EdWorld
                </span>
                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded-md bg-gradient-to-r from-brand-wash to-brand-wash text-foreground">
                  CO.
                </span>
              </div>
              <span className="font-semibold text-[10px] uppercase tracking-wider text-brand mt-1">
                Skills &amp; Career OS
              </span>
            </div>
          </Link>

          {/* Sign In / Sign Up Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-background border border-border">
            {renderTabButton("login", "Sign In", loginHref || "/auth/login")}
            {renderTabButton("signup", "Sign Up", signupHref || "/auth/signup")}
          </div>
        </div>

        {/* Form Header */}
        <div className="space-y-1.5">
          <h1 className="font-display font-black text-2xl sm:text-3xl text-brand tracking-tight [text-shadow:var(--gold-text-glow)]">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-brand leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* Form Content */}
        <div className="w-full">{activeTab !== "reset" && <WorkspaceChoice />}
          {children}</div>
      </div>
    </div>
  );
}

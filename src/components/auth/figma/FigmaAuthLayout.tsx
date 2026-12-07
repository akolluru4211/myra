"use client";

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
}: FigmaAuthLayoutProps) {
  const renderTabButton = (tab: "login" | "signup", label: string, href: string) => {
    const isActive = activeTab === tab;
    const className = `flex-1 sm:flex-none text-center px-4 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
      isActive
        ? "bg-black text-white font-bold shadow-xs"
        : "bg-transparent text-neutral-600 hover:text-black font-semibold"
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
    <div className="min-h-screen w-full bg-white text-black font-sans selection:bg-black selection:text-white grid grid-cols-1 lg:grid-cols-2">
      {/* Left Side: Myra AI Mascot Visual Panel (fixed viewport height, never resized/stretched) */}
      <div className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen relative bg-[#f3f4f6] items-center justify-center overflow-hidden border-r border-neutral-200 p-6">
        <img
          src="/images/myra-auth-hero.jpg"
          alt="Myra AI — EdWorld Co. Mascot"
          className="max-w-full max-h-full w-auto h-auto object-contain select-none"
        />
        {/* Subtle bottom caption */}
        <div className="absolute bottom-8 left-8 right-8 z-10 flex items-center justify-between pointer-events-none">
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-white/90 backdrop-blur-md border border-neutral-200/80 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold text-black tracking-tight">
              Myra AI &bull; Skills &amp; Career OS
            </span>
          </div>
        </div>
      </div>

      {/* Right Side: Clean White Sign In / Sign Up Workspace */}
      <div className="flex flex-col justify-center items-center px-5 py-8 sm:px-10 lg:px-14 bg-white min-h-screen">
        <div className="w-full max-w-md space-y-6 animate-in fade-in duration-200">
          {/* Top Brand Logo (Full Black Background, No Blue) + Sign In / Sign Up Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-200">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-black flex items-center justify-center border border-black shadow-sm group-hover:scale-105 transition-transform shrink-0">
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
                  <span className="font-black text-lg text-black tracking-tight">
                    Edworld
                  </span>
                  <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded-md bg-black text-white">
                    CO.
                  </span>
                </div>
                <span className="font-semibold text-[10px] uppercase tracking-wider text-neutral-500 mt-1">
                  Skills &amp; Career OS
                </span>
              </div>
            </Link>

            {/* Sign In / Sign Up Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-neutral-100 border border-neutral-200">
              {renderTabButton("login", "Sign In", "/auth/login")}
              {renderTabButton("signup", "Sign Up", "/auth/signup")}
            </div>
          </div>

          {/* Mobile Myra Banner (visible only on smaller screens) */}
          <div className="flex lg:hidden items-center gap-3 p-3 rounded-2xl bg-[#f3f4f6] border border-neutral-200">
            <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-white shrink-0 border border-neutral-200">
              <Image
                src="/images/myra-auth-hero.jpg"
                alt="Myra AI"
                fill
                sizes="48px"
                className="object-cover object-left"
              />
            </div>
            <div>
              <p className="text-xs font-bold text-black">Myra AI Copilot</p>
              <p className="text-[11px] text-neutral-600">
                Sign up or sign in to access EdWorld Co.
              </p>
            </div>
          </div>

          {/* Form Header */}
          <div className="space-y-1.5">
            <h1 className="font-display font-black text-2xl sm:text-3xl text-black tracking-tight">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              {subtitle}
            </p>
          </div>

          {/* Form Content */}
          <div className="w-full">{children}</div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Sparkles, Menu, Award, Star } from "lucide-react";

interface FigmaStudyCraftCardProps {
  onOpenGuide?: () => void;
}

export default function FigmaStudyCraftCard({ onOpenGuide }: FigmaStudyCraftCardProps) {
  return (
    <div
      onClick={onOpenGuide}
      className="relative overflow-hidden rounded-[36px] bg-background hover:bg-brand-wash/90 border border-amber-200/70 p-6 sm:p-7 shadow-[0_12px_36px_rgba(254,240,138,0.3)] transition-all duration-300 hover:shadow-[0_16px_44px_rgba(250,204,21,0.3)] group cursor-pointer flex flex-col justify-between"
    >
      <div className="relative z-10 flex items-center justify-between">
        <h3 className="text-xl sm:text-2xl font-black text-black tracking-tight">Study Craft</h3>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 border border-amber-200 text-amber-900 text-xs font-mono font-black shadow-2xs">
            <Award className="w-3.5 h-3.5 text-amber-600" />
            <span>#2</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-white/90 border border-amber-200/60 flex items-center justify-center text-amber-900 shadow-2xs">
            <Menu className="w-4 h-4" />
          </div>
        </div>
      </div>

      <div className="relative z-10 py-10 flex items-center justify-center">
        <div className="w-24 h-24 rounded-3xl bg-amber-100 border border-amber-200 flex items-center justify-center">
          <Sparkles className="w-12 h-12 text-amber-600" />
        </div>
      </div>

      <div className="relative z-10 space-y-3 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-base sm:text-lg font-black text-black flex items-center gap-1.5">
              <span>Science Play</span>
            </h4>
            <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2 max-w-[220px]">
              Explore code, algorithms, and science labs with interactive study tools.
            </p>
          </div>
          <div className="w-12 h-12 rounded-full border-2 border-dashed border-amber-400/80 bg-white flex flex-col items-center justify-center shrink-0 shadow-2xs">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span className="text-[10px] font-black text-black">5.0</span>
          </div>
        </div>
      </div>
    </div>
  );
}

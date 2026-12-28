"use client";

import React, { useEffect } from "react";
import { Volume2, VolumeX, Mic } from "lucide-react";

export type TeddyState = "idle" | "speaking" | "listening" | "thinking";

interface TeddyInterviewerAvatarProps {
  state: TeddyState;
  questionText?: string;
  isAudioMuted?: boolean;
  voiceChoice?: string;
  speakingSpeed?: number;
  companyTrack?: string;
  onToggleMute?: () => void;
  onSpeechEnd?: () => void;
}

export default function TeddyInterviewerAvatar({
  state,
  questionText,
  isAudioMuted = false,
  companyTrack,
  onToggleMute,
  onSpeechEnd,
}: TeddyInterviewerAvatarProps) {
  useEffect(() => {
    if (state === "speaking" && onSpeechEnd) {
      const timer = setTimeout(onSpeechEnd, 1500);
      return () => clearTimeout(timer);
    }
  }, [state, questionText, onSpeechEnd]);

  return (
    <div className="h-full min-h-[380px] rounded-3xl bg-background border border-white/10 p-6 flex flex-col justify-between text-white">
      <div className="flex items-center justify-between">
        <span className="px-3 py-1 rounded-full bg-white/10 text-xs font-mono uppercase tracking-wider text-blue-300">
          {companyTrack || "Technical Panel"} · {state}
        </span>
        {onToggleMute && (
          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label={isAudioMuted ? "Unmute interviewer" : "Mute interviewer"}
          >
            {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        )}
      </div>

      <div className="flex flex-col items-center justify-center text-center space-y-4 my-auto">
        <div className="w-24 h-24 rounded-full bg-blue-600/20 border-2 border-blue-400/50 flex items-center justify-center">
          <Mic className="w-10 h-10 text-blue-300" />
        </div>
        {questionText && (
          <p className="text-sm text-slate-200 max-w-md leading-relaxed">{questionText}</p>
        )}
      </div>

      <div className="text-[11px] font-mono text-slate-400 text-center">
        EdWorld Mock Interview Studio
      </div>
    </div>
  );
}

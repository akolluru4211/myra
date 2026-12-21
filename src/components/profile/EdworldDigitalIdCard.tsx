"use client";

import Image from "next/image";
import { skillLabels } from "@/lib/skill-labels";
import { useRef, useState } from "react";
import { Check, Copy, Download, GraduationCap, ShieldCheck } from "lucide-react";

interface EdworldDigitalIdCardProps {
  userId?: string;
  name: string;
  username?: string;
  headline?: string;
  email?: string;
  avatarUrl?: string;
  careerStage?: string;
  skills?: unknown[];
  shareUrl?: string;
  college?: string;
  degree?: string;
  branch?: string;
  graduationYear?: number | string;
}

const width = 720;
const height = 440;

function abbreviate(value: string, maxLength: number) {
  const characters = Array.from(value.trim());
  return characters.length > maxLength
    ? characters.slice(0, maxLength - 1).join("") + "…"
    : characters.join("");
}

export default function EdworldDigitalIdCard({
  userId,
  name,
  username,
  headline,
  email,
  avatarUrl,
  careerStage,
  skills = [],
  shareUrl,
  college,
  degree,
  branch,
  graduationYear,
}: EdworldDigitalIdCardProps) {
  const cardRef = useRef<SVGSVGElement>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState("");

  const cardId = userId ? `EDW-STU-${userId.replace(/-/g, "").slice(0, 5).toUpperCase()}` : "";
  const program = [degree, branch].filter(Boolean).join(" · ");
  const details = [college, program, graduationYear && `Class of ${graduationYear}`].filter(
    (value): value is string => typeof value === "string" && Boolean(value.trim()),
  );
  const initial = (name.trim() || "E").charAt(0).toUpperCase();
  const topSkills = skillLabels(skills).slice(0, 4);
  const resolvedShareUrl =
    shareUrl ||
    (username
      ? typeof window !== "undefined"
        ? `${window.location.origin}/${username}`
        : `https://edworld.co.in/${username}`
      : "");

  async function handleCopyShareLink() {
    if (!resolvedShareUrl) return;
    try {
      await navigator.clipboard.writeText(resolvedShareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  async function downloadCard() {
    if (!cardRef.current || !cardId || busy) return;
    setBusy(true);
    setFeedback("");
    try {
      const artwork = new XMLSerializer().serializeToString(cardRef.current);
      const image = new window.Image();
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(artwork);
      await image.decode();

      const canvas = document.createElement("canvas");
      canvas.width = width * 2;
      canvas.height = height * 2;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image rendering is unavailable");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!png) throw new Error("PNG encoding failed");
      const downloadUrl = URL.createObjectURL(png);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${cardId}-student-id.png`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
      setFeedback("Student ID image prepared.");
    } catch {
      setFeedback("Couldn’t create the ID image. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const printedName = abbreviate(name, 26);

  if (!cardId) return <p className="text-sm text-[var(--text-muted)]">Your student ID is unavailable.</p>;

  return (
    <div className="space-y-3">
      {/* Redesigned Interactive Digital Student ID Card */}
      <div className="rounded-3xl border border-[#e7bf61]/45 bg-gradient-to-br from-[#141414] via-[#191610] to-[#0f0f0f] p-5 sm:p-6 text-[#f3d58e] shadow-[0_0_30px_rgba(231,191,97,0.12)] space-y-5">
        {/* Top Brand & Verification Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7bf61]/20 pb-3.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold tracking-widest text-[#fae3a3] uppercase">
              EDWORLD CO.
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#2b2416] border border-[#e7bf61]/40 text-[10px] font-mono font-bold text-[#e7bf61]">
              {careerStage || "MEMBER"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{cardId}</span>
          </div>
        </div>

        {/* Profile Image + Identity Details */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-[#e7bf61]/60 bg-[#2b2416] overflow-hidden flex items-center justify-center shrink-0 shadow-md">
            {avatarUrl ? (
              <Image unoptimized width={128} height={128} src={avatarUrl} alt={name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-2xl sm:text-3xl font-black text-[#fae3a3]">{initial}</span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-lg sm:text-xl font-black text-white truncate">{name}</h3>
            {username && (
              <p className="text-xs font-mono text-[#e7bf61] truncate">@{username}</p>
            )}
            {headline && (
              <p className="text-xs text-[#d6c294] line-clamp-2">{headline}</p>
            )}
            {email && (
              <p className="text-[11px] font-mono text-[#a69265] truncate">{email}</p>
            )}
          </div>
        </div>

        {/* Academic & Skills Details */}
        {(details.length > 0 || topSkills.length > 0) && (
          <div className="space-y-2.5 pt-1">
            {details.length > 0 && (
              <div className="flex items-start gap-2 text-xs text-[#e5d2a4]">
                <GraduationCap className="w-4 h-4 text-[#e7bf61] shrink-0 mt-0.5" />
                <span className="leading-snug">{details.join(" · ")}</span>
              </div>
            )}
            {topSkills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {topSkills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2.5 py-0.5 rounded-full bg-[#241f14] border border-[#e7bf61]/30 text-[10px] font-semibold text-[#fae3a3]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hidden High-Res SVG Template for PNG Download */}
      <svg
        ref={cardRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className="hidden"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="id-avatar-clip">
            <rect x="36" y="108" width="112" height="112" rx="20" />
          </clipPath>
        </defs>
        <rect width={width} height={height} rx="24" fill="#141414" />
        <rect x="8" y="8" width={width - 16} height={height - 16} rx="20" fill="none" stroke="#e7bf61" strokeOpacity="0.4" strokeWidth="2" />
        <text x="36" y="54" fill="#fae3a3" fontFamily="system-ui, sans-serif" fontSize="14" fontWeight="700" letterSpacing="2">
          EDWORLD CO. · DIGITAL MEMBER ID
        </text>
        <text x={width - 36} y="54" textAnchor="end" fill="#6ee7b7" fontFamily="monospace" fontSize="14" fontWeight="700">
          {cardId}
        </text>
        <line x1="36" y1="76" x2={width - 36} y2="76" stroke="#e7bf61" strokeOpacity="0.25" />
        {avatarUrl ? (
          <image href={avatarUrl} x="36" y="108" width="112" height="112" preserveAspectRatio="xMidYMid slice" clipPath="url(#id-avatar-clip)" />
        ) : (
          <>
            <rect x="36" y="108" width="112" height="112" rx="20" fill="#2b2416" stroke="#e7bf61" strokeOpacity="0.5" />
            <text x="92" y="176" textAnchor="middle" fill="#fae3a3" fontFamily="system-ui, sans-serif" fontSize="42" fontWeight="800">
              {initial}
            </text>
          </>
        )}
        <text x="172" y="140" fill="#ffffff" fontFamily="system-ui, sans-serif" fontSize="28" fontWeight="800">
          {printedName}
        </text>
        {username && (
          <text x="172" y="170" fill="#e7bf61" fontFamily="monospace" fontSize="15" fontWeight="600">
            @{abbreviate(username, 32)}
          </text>
        )}
        {headline && (
          <text x="172" y="200" fill="#d6c294" fontFamily="system-ui, sans-serif" fontSize="15">
            {abbreviate(headline, 48)}
          </text>
        )}
        {details.slice(0, 2).map((line, index) => (
          <text key={line} x="36" y={272 + index * 28} fill="#e5d2a4" fontFamily="system-ui, sans-serif" fontSize="16">
            {abbreviate(line, 56)}
          </text>
        ))}
        <text x="36" y={height - 34} fill="#a69265" fontFamily="monospace" fontSize="13">
          {resolvedShareUrl ? abbreviate(resolvedShareUrl, 58) : "https://edworld.co.in"}
        </text>
      </svg>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={downloadCard}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl border border-[#e7bf61]/40 bg-[#151515] px-4 py-2 text-xs font-bold text-[#fae3a3] hover:bg-[#1f1b13] disabled:opacity-60 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-[#e7bf61]" />
          <span>{busy ? "Preparing..." : "Download ID Card"}</span>
        </button>

        {resolvedShareUrl && (
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-[#5C59E8]" />}
            <span>{copied ? "Share Link Copied" : "Copy Profile Share Link"}</span>
          </button>
        )}

        {feedback && (
          <span role="status" className="text-xs text-slate-600">
            {feedback}
          </span>
        )}
      </div>
    </div>
  );
}

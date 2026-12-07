"use client";

import { useRef, useState } from "react";
import { Download } from "lucide-react";

interface EdworldDigitalIdCardProps {
  userId?: string;
  name: string;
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
  college,
  degree,
  branch,
  graduationYear,
}: EdworldDigitalIdCardProps) {
  const cardRef = useRef<SVGSVGElement>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const cardId = userId ? `EDW-STU-${userId.replace(/-/g, "").slice(0, 5).toUpperCase()}` : "";
  const program = [degree, branch].filter(Boolean).join(" · ");
  const details = [college, program, graduationYear && `Class of ${graduationYear}`].filter(
    (value): value is string => typeof value === "string" && Boolean(value.trim()),
  );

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

  const printedName = abbreviate(name, 27);

  if (!cardId) return <p className="text-sm text-[var(--text-muted)]">Your student ID is unavailable.</p>;

  return (
    <div className="max-w-xl space-y-3">
      <svg
        ref={cardRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={`EdWorld student ID for ${name}, ${cardId}`}
        className="block h-auto w-full"
        fontFamily="system-ui, sans-serif"
      >
        <rect width={width} height={height} fill="#0a0a0a" />
        <rect x="1" y="1" width={width - 2} height={height - 2} rx="24" fill="#13110e" stroke="#b79249" strokeWidth="2" />
        <path d="M40 105H680M40 338H680" fill="none" stroke="#6b552c" />
        <text x="42" y="69" fill="#e7bf61" fontSize="27" fontWeight="700">EdWorld Co.</text>
        <text x="678" y="68" textAnchor="end" fill="#f3d58e" fontSize="18" letterSpacing="2">STUDENT ID</text>
        <text x="42" y="174" fill="#f3d58e" fontSize={Array.from(printedName).length > 18 ? 23 : 34} fontWeight="700">{printedName}</text>
        {details.map((detail, index) => (
          <text key={index} x="42" y={220 + index * 34} fill="#d7b878" fontSize={Array.from(detail).length > 28 ? 15 : 22}>
            {abbreviate(detail, 42)}
          </text>
        ))}
        <text x="42" y="388" fill="#e7bf61" fontSize="24" fontWeight="700" letterSpacing="2">{cardId}</text>
      </svg>
      <button type="button" onClick={downloadCard} disabled={busy} className="btn-primary inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold">
        <Download size={16} aria-hidden="true" />
        {busy ? "Preparing image…" : "Download student ID (PNG)"}
      </button>
      <p role="status" className="text-sm text-[var(--text-muted)]">{feedback}</p>
    </div>
  );
}

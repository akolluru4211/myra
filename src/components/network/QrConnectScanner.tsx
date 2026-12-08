"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import jsQR from "jsqr";
import { Camera, CheckCircle2, ExternalLink, Loader2, QrCode, ScanLine, Upload, UserPlus, X } from "lucide-react";

interface QrConnectScannerProps {
  onConnected?: (targetUserId: string) => void;
  compact?: boolean;
}

interface ConnectedPortfolioUser {
  id: string;
  name: string;
  username: string;
  headline?: string;
  portfolioPath: string;
}

function extractTargetIdentifier(rawText: string): { userId: string | null; handle: string | null } {
  const trimmed = rawText.trim();
  if (!trimmed) return { userId: null, handle: null };

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(trimmed)) return { userId: trimmed, handle: null };

  const customMatch = trimmed.match(/edworld:connect:([0-9a-f-]{36})/i);
  if (customMatch) return { userId: customMatch[1], handle: null };

  try {
    const url = new URL(trimmed);
    const connectParam = url.searchParams.get("connect");
    if (connectParam && uuidRegex.test(connectParam)) {
      return { userId: connectParam, handle: null };
    }
    const uMatch = url.pathname.match(/^\/u\/([^/]+)/i);
    if (uMatch?.[1]) {
      return uuidRegex.test(uMatch[1]) ? { userId: uMatch[1], handle: null } : { userId: null, handle: decodeURIComponent(uMatch[1]) };
    }
    const rootMatch = url.pathname.match(/^\/([a-zA-Z0-9_-]{2,64})$/);
    if (rootMatch?.[1]) {
      return { userId: null, handle: rootMatch[1] };
    }
  } catch {
    const queryMatch = trimmed.match(/[?&]connect=([0-9a-f-]{36})/i);
    if (queryMatch) return { userId: queryMatch[1], handle: null };
    if (/^[a-zA-Z0-9_-]{2,64}$/.test(trimmed)) {
      return { userId: null, handle: trimmed };
    }
  }

  return { userId: null, handle: null };
}

export default function QrConnectScanner({ onConnected, compact = false }: QrConnectScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [scanning, setScanning] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connectedUser, setConnectedUser] = useState<ConnectedPortfolioUser | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const connectToScannedValue = async (raw: string) => {
    const { userId: directUserId, handle } = extractTargetIdentifier(raw);
    if (!directUserId && !handle) {
      setStatusMessage({
        type: "error",
        text: "Unrecognized QR code. Scan a valid EdWorld Profile QR or paste a connect link.",
      });
      return;
    }

    setConnecting(true);
    setStatusMessage(null);
    setConnectedUser(null);
    try {
      let targetUserId = directUserId;
      let resolvedProfile: any = null;

      // Resolve handle or fetch public portfolio profile
      const lookupKey = targetUserId || handle!;
      const profileRes = await fetch(`/api/profile/public/${encodeURIComponent(lookupKey)}`, {
        credentials: "include",
      });
      const profileJson = await profileRes.json().catch(() => ({}));
      if (profileRes.ok && profileJson?.success && profileJson?.data) {
        resolvedProfile = profileJson.data;
        if (!targetUserId && resolvedProfile.id) {
          targetUserId = resolvedProfile.id;
        }
      }

      if (!targetUserId) {
        setStatusMessage({
          type: "error",
          text: "Could not find an EdWorld member for this QR code.",
        });
        return;
      }

      const res = await fetch("/api/network/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          receiverId: targetUserId,
          requestType: "peer",
          message: "Connected via EdWorld QR Scanner",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setStatusMessage({
          type: "error",
          text: data.error || "Unable to send connection request.",
        });
        return;
      }

      const portfolioHandle = resolvedProfile?.username || targetUserId;
      setConnectedUser({
        id: targetUserId,
        name: resolvedProfile?.name || "EdWorld Member",
        username: portfolioHandle,
        headline: resolvedProfile?.headline || undefined,
        portfolioPath: `/u/${encodeURIComponent(portfolioHandle)}/portfolio`,
      });
      setStatusMessage({
        type: "success",
        text: data.message || "Connection request sent! You can now view their portfolio.",
      });
      setManualInput("");
      onConnected?.(targetUserId);
    } catch (err: any) {
      setStatusMessage({
        type: "error",
        text: err?.message || "Network error while connecting.",
      });
    } finally {
      setConnecting(false);
    }
  };

  const startCameraScan = async () => {
    setStatusMessage(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatusMessage({
        type: "error",
        text: "Camera access is unavailable in this browser. Upload a QR image or paste the connect link below.",
      });
      return;
    }

    const BarcodeDetectorCtor = (window as any).BarcodeDetector;

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setScanning(true);

      setTimeout(async () => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});

        const detector = BarcodeDetectorCtor ? new BarcodeDetectorCtor({ formats: ["qr_code"] }) : null;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        const tick = async () => {
          const video = videoRef.current;
          if (!video || !streamRef.current) return;
          try {
            if (detector) {
              const barcodes = await detector.detect(video);
              if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                const rawVal = barcodes[0].rawValue;
                stopCamera();
                await connectToScannedValue(rawVal);
                return;
              }
            } else if (ctx && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "dontInvert",
              });
              if (decoded?.data) {
                stopCamera();
                await connectToScannedValue(decoded.data);
                return;
              }
            }
          } catch {}
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }, 100);
    } catch {
      stopCamera();
      setStatusMessage({
        type: "error",
        text: "Camera permission denied. Allow camera access or upload a QR image below.",
      });
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);

    const BarcodeDetectorCtor = (window as any).BarcodeDetector;

    try {
      const bitmap = await createImageBitmap(file);
      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
        const codes = await detector.detect(bitmap);
        if (codes && codes.length > 0 && codes[0].rawValue) {
          await connectToScannedValue(codes[0].rawValue);
          return;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          await connectToScannedValue(decoded.data);
          return;
        }
      }

      setStatusMessage({ type: "error", text: "No QR code found in the selected image." });
    } catch {
      setStatusMessage({ type: "error", text: "Could not read QR code from image." });
    }
  };

  return (
    <div
      className={`rounded-3xl border border-[#e7bf61]/35 bg-[#151515] text-[#f3d58e] ${
        compact ? "p-4 space-y-3" : "p-5 space-y-4"
      } shadow-[0_0_24px_rgba(231,191,97,0.1)]`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#2b2416] border border-[#e7bf61]/40 flex items-center justify-center text-[#e7bf61]">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#fae3a3]">QR Networking Scanner</h3>
            <p className="text-[11px] text-[#c2a878]">Scan another student&apos;s Profile QR to connect instantly</p>
          </div>
        </div>
        {scanning && (
          <button
            type="button"
            onClick={stopCamera}
            className="p-1.5 rounded-lg bg-[#202020] text-[#c2a878] hover:text-white cursor-pointer"
            aria-label="Stop camera"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {scanning && (
        <div className="relative rounded-2xl overflow-hidden border border-[#e7bf61]/60 bg-black aspect-square max-h-64 mx-auto">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="pointer-events-none absolute inset-6 border-2 border-[#e7bf61]/80 rounded-2xl flex items-center justify-center">
            <ScanLine className="w-8 h-8 text-[#e7bf61] animate-pulse" />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={scanning ? stopCamera : startCameraScan}
          disabled={connecting}
          className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#fae3a3] via-[#e7bf61] to-[#d5a749] text-[#17120a] font-extrabold text-xs flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(231,191,97,0.3)] cursor-pointer disabled:opacity-60"
        >
          <Camera className="w-4 h-4" />
          <span>{scanning ? "Stop Camera" : "Scan QR"}</span>
        </button>

        <label className="py-2.5 px-3 rounded-xl bg-[#202020] hover:bg-[#29251b] border border-[#39352c] text-[#f3d58e] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4 text-[#e7bf61]" />
          <span>Upload QR</span>
          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
        </label>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void connectToScannedValue(manualInput);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder="Paste EdWorld connect URL or ID..."
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0a0a0a] border border-[#39352c] text-xs text-[#fae3a3] placeholder:text-[#c2a878]/60 focus:outline-none focus:border-[#e7bf61]"
        />
        <button
          type="submit"
          disabled={connecting || !manualInput.trim()}
          className="px-3.5 py-2 rounded-xl bg-[#2b2416] hover:bg-[#39301c] border border-[#e7bf61]/40 text-[#fae3a3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
          <span>Connect</span>
        </button>
      </form>

      {statusMessage && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            statusMessage.type === "success"
              ? "bg-emerald-950/60 border border-emerald-500/40 text-emerald-200"
              : "bg-rose-950/60 border border-rose-500/40 text-rose-200"
          }`}
        >
          {statusMessage.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {connectedUser && (
        <div className="p-3 rounded-2xl bg-[#1d1a14] border border-[#e7bf61]/40 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#fae3a3] truncate">{connectedUser.name}</p>
            <p className="text-[11px] text-[#c2a878] truncate">
              {connectedUser.headline || `@${connectedUser.username}`}
            </p>
          </div>
          <Link
            href={connectedUser.portfolioPath}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#e7bf61] text-[#17120a] text-[11px] font-extrabold hover:bg-[#fae3a3] transition-colors"
          >
            <span>View Portfolio</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}

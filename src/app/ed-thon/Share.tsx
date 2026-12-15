"use client";

import { useState } from "react";
import { Share2, Copy } from "lucide-react";
import { eventUrl, eventDescription } from "./january";

export default function Share() {
  const [message,setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(eventUrl);
      setMessage("Link copied");
    } catch {
      setMessage(eventUrl);
    }
  }
  async function share() {
    setMessage("");
    if (navigator.share) {
      try {
        await navigator.share({title:"EdThon 2027", text:eventDescription, url:eventUrl});
        return;
      } catch (err) {
        if (err instanceof Error && err.name==="AbortError") return;
      }
    }
    await copy();
  }
  return <div className="flex flex-wrap items-center gap-x-5 text-sm font-semibold">
    <button type="button" onClick={share} className="flex min-h-11 items-center gap-2"><Share2 size={16} aria-hidden/>Share</button>
    <button type="button" onClick={copy} className="flex min-h-11 items-center gap-2"><Copy size={16} aria-hidden/>Copy link</button>
    <span role="status" className="select-all">{message}</span>
  </div>;
}

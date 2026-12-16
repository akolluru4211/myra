"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sparkles, X, Send, Trash2, Loader2, AlertCircle, MessageSquarePlus } from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
}

const QUICK_ACTIONS = [
  { id: "explain_topic", label: "Explain a topic", prompt: "Explain this concept in simple terms: " },
  { id: "exam_prep", label: "Exam prep", prompt: "Help me prepare a revision plan for my upcoming exam on " },
  { id: "study_timetable", label: "Study plan", prompt: "Create a realistic daily study timetable for " },
  { id: "attendance_math", label: "Attendance math", prompt: "Calculate how many classes I need to attend or can miss: " },
  { id: "english_practice", label: "Practice English", prompt: "Help me practice English speaking/writing for " },
  { id: "resume_help", label: "Resume help", prompt: "Review and improve my resume bullet point: " },
];

export default function MyraAssistantDrawer() {
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [quickAction, setQuickAction] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/myra/chat", { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        setConversations(json.conversations || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadMessages = async (convId: string) => {
    setActiveConvId(convId);
    setError(null);
    const res = await fetch(`/api/myra/chat?conversationId=${convId}`, { credentials: "include" });
    if (res.ok) {
      const json = await res.json();
      setMessages(json.messages || []);
    }
  };

  useEffect(() => {
    if (open) loadConversations();
  }, [open, loadConversations]);

  // Allow other components (like EdToday) to open Myra with a prefilled prompt
  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ prompt?: string; quickAction?: string }>;
      setOpen(true);
      if (custom.detail?.prompt) setInput(custom.detail.prompt);
      if (custom.detail?.quickAction) setQuickAction(custom.detail.quickAction);
    };
    window.addEventListener("edworld:open-myra", handler);
    return () => window.removeEventListener("edworld:open-myra", handler);
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setSending(true);
    setError(null);
    setMessages((prev) => [...prev, { id: `tmp-${Date.now()}`, role: "user", content: text }]);
    setInput("");

    try {
      const res = await fetch("/api/myra/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ conversationId: activeConvId, message: text, quickAction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Myra AI is unavailable right now.");
      setActiveConvId(json.conversationId);
      setMessages((prev) => [...prev, json.reply]);
      setQuickAction(null);
      loadConversations();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to contact Myra AI");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConv = async (convId: string) => {
    await fetch(`/api/myra/chat?conversationId=${convId}`, { method: "DELETE", credentials: "include" });
    if (activeConvId === convId) {
      setActiveConvId(null);
      setMessages([]);
    }
    loadConversations();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask Myra AI"
        className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-600 text-white text-sm font-semibold shadow-lg hover:bg-emerald-700 transition-colors"
      >
        <Sparkles className="w-4 h-4" />
        <span>Ask Myra</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-md bg-white text-black h-full flex flex-col border-l border-slate-200 shadow-2xl">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600" />
                <div>
                  <h2 className="font-bold text-sm text-black">Myra AI · Student Assistant</h2>
                  <p className="text-[11px] text-slate-500">Study help, attendance math, exams &amp; career</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => { setActiveConvId(null); setMessages([]); setError(null); }}
                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                  title="New chat"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setOpen(false)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Recent conversations strip */}
            {conversations.length > 0 && (
              <div className="px-4 py-2 border-b border-slate-100 flex gap-2 overflow-x-auto">
                {conversations.slice(0, 5).map((c) => (
                  <div key={c.id} className="inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-full bg-slate-100 text-xs">
                    <button type="button" onClick={() => loadMessages(c.id)} className="max-w-[120px] truncate font-medium text-black">
                      {c.title}
                    </button>
                    <button type="button" onClick={() => handleDeleteConv(c.id)} className="text-slate-400 hover:text-red-600">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Quick actions */}
            <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap gap-1.5">
              {QUICK_ACTIONS.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  onClick={() => { setQuickAction(qa.id); setInput(qa.prompt); }}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-full border border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-600"
                >
                  {qa.label}
                </button>
              ))}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-500">
                  Ask Myra anything about your classes, exams, attendance, notes, or career.
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl text-sm whitespace-pre-wrap ${
                      m.role === "user" ? "bg-emerald-600 text-white ml-8" : "bg-slate-100 text-black mr-6"
                    }`}
                  >
                    {m.content}
                  </div>
                ))
              )}
              {error && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Composer */}
            <form onSubmit={handleSend} className="p-3 border-t border-slate-200 flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Myra..."
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

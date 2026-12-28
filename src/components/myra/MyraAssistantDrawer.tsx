"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles, X, Send, Trash2, Loader2, AlertCircle, MessageSquarePlus } from "lucide-react";
import styles from "./MyraAssistantDrawer.module.css";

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
  const [personalize,setPersonalize]=useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const messageLog = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    if (open && !dialog.current?.open) {
      dialog.current?.showModal();
      composer.current?.focus();
    } else if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  useEffect(() => {
    const log = messageLog.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, sending, error]);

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
    setError(null);
    try {
      const res = await fetch(`/api/myra/chat?conversationId=${convId}`, { credentials: "include" });
      if (!res.ok) throw new Error("This conversation could not be opened. Try again.");
      const json = await res.json();
      setActiveConvId(convId);
      setMessages(json.messages || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "This conversation could not be opened. Try again.");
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
    if (!input.trim() || pending.current) return;
    const text = input.trim();
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort(), 32000);
    const temporaryId = `tmp-${Date.now()}`;
    setSending(true);
    setError(null);
    setMessages((prev) => [...prev, { id: temporaryId, role: "user", content: text }]);
    setInput("");

    try {
      const res = await fetch("/api/myra/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify({ conversationId: activeConvId, message: text, quickAction, personalize }),
      });
      const json = await res.json();
      if (!res.ok || !json.reply?.content) throw new Error(json.error || "Myra AI is unavailable right now.");
      setActiveConvId(json.conversationId);
      setMessages((prev) => [...prev, json.reply]);
      setQuickAction(null);
      loadConversations();
    } catch (err: unknown) {
      setMessages(prev => prev.filter(message => message.id !== temporaryId));
      setInput(text);
      setError(controller.signal.aborted ? "Myra took too long to respond. Your message is ready to retry." : err instanceof Error ? err.message : "Failed to contact Myra AI");
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setSending(false);
    }
  };

  const handleDeleteConv = async (convId: string) => {
    try {
      const res = await fetch(`/api/myra/chat?conversationId=${convId}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("This conversation could not be deleted. Try again.");
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      loadConversations();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "This conversation could not be deleted. Try again.");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ask Myra AI"
        className={`${styles.launcher} btn-primary`}
      >
        <Sparkles className="w-4 h-4" />
        <span>Ask Myra</span>
      </button>

      <dialog ref={dialog} aria-labelledby="myra-assistant-title" className={styles.dialog} onClose={() => setOpen(false)}>
          <div className={styles.panel}>
            <div className={styles.header}>
              <div className={styles.identity}>
                <Sparkles className="size-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 id="myra-assistant-title">Myra</h2>
                  <p>Study &amp; career assistant</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => { setActiveConvId(null); setMessages([]); setError(null); }}
                  disabled={sending}
                  className={styles.iconButton}
                  aria-label="Start new Myra chat"
                  title="New chat"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                </button>
                <button type="button" aria-label="Close Myra assistant" onClick={() => setOpen(false)} className={styles.iconButton}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Recent conversations strip */}
            {conversations.length > 0 && (
              <nav aria-label="Recent Myra conversations" className={styles.recent}>
                {conversations.slice(0, 5).map((c) => (
                  <div key={c.id} className={styles.conversation}>
                    <button type="button" disabled={sending} aria-current={activeConvId === c.id ? "page" : undefined} onClick={() => loadMessages(c.id)} className="max-w-[160px] truncate font-medium">
                      {c.title}
                    </button>
                    <button type="button" disabled={sending} aria-label={`Delete conversation: ${c.title}`} onClick={() => handleDeleteConv(c.id)} className={styles.iconButton}>
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </nav>
            )}

            {/* Quick actions */}
            <details className={styles.shortcuts}>
              <summary>Study shortcuts</summary>
              <div>
              {QUICK_ACTIONS.map((qa) => (
                <button
                  key={qa.id}
                  type="button"
                  onClick={() => { setQuickAction(qa.id); setInput(qa.prompt); }}
                  className={styles.shortcut}
                  aria-pressed={quickAction === qa.id}
                  disabled={sending}
                >
                  {qa.label}
                </button>
              ))}
              </div>
            </details>

            {/* Messages */}
            <div ref={messageLog} role="log" aria-label="Myra conversation" aria-live="polite" aria-relevant="additions text" aria-busy={sending} className={styles.messages}>
              {messages.length === 0 ? (
                <div className={styles.empty}>
                  <h3>What would you like to work on?</h3>
                  <p>Ask a question or choose a study shortcut.</p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`${styles.message} ${m.role === "user" ? styles.userMessage : styles.assistantMessage}`}
                  >
                    <span className={styles.speaker}>{m.role === "user" ? "You" : "Myra"}</span>
                    {m.content}
                  </div>
                ))
              )}
              {sending && <p role="status" className={styles.status}><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Myra is thinking…</p>}
              {error && (
                <div role="alert" className={styles.error}>
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0"><p>{error}</p>
                    <button type="button" className={styles.guideButton} onClick={() => {
                      dialog.current?.close();
                      window.dispatchEvent(new CustomEvent("open-myra-copilot", {detail:{prompt:input,mode:"guide"}}));
                    }}>Open Myra study guide <span aria-hidden="true">→</span></button>
                  </div>
                </div>
              )}
            </div>

            {/* Composer */}
            <form onSubmit={handleSend} className={styles.composer}>
              <label className={styles.context}><input type="checkbox" checked={personalize} disabled={sending} onChange={e=>setPersonalize(e.target.checked)}/><span>Use my role, course progress and open task titles to tailor answers.</span></label>
              <label htmlFor="myra-assistant-message" className="sr-only">Message Myra assistant</label>
              <textarea
                ref={composer}
                id="myra-assistant-message"
                rows={2}
                maxLength={4000}
                readOnly={sending}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Myra..."
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
              />
              <button
                type="submit"
                aria-label={sending ? "Waiting for Myra" : "Send message to Myra"}
                disabled={sending || !input.trim()}
                className={`${styles.send} btn-primary`}
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </div>
      </dialog>
    </>
  );
}

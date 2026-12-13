"use client";

export const dynamic = "force-dynamic";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Mic, MicOff, Video, VideoOff, Send, Sparkles, Play,
  CheckCircle2, Loader2, AlertCircle, Clock, Code2
} from "lucide-react";
import AuthGuard from "@/components/auth/AuthGuard";

interface SessionData {
  id: string;
  target_role: string;
  category: string;
  mode: "text" | "voice" | "video" | "coding";
  duration_minutes: number;
  persona: string;
  status: string;
}

interface QuestionData {
  index: number;
  text: string;
  type: string;
  focusArea?: string;
  codingPrompt?: {
    title: string;
    description: string;
    examples?: { input: string; output: string }[];
    starterCode?: Record<string, string>;
  } | null;
}

export default function InterviewSessionRoomPage() {
  return (
    <AuthGuard>
      <InterviewSessionRoomContent />
    </AuthGuard>
  );
}

function InterviewSessionRoomContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sessionId = params?.id;

  const [session, setSession] = useState<SessionData | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<QuestionData | null>(null);
  const [transcript, setTranscript] = useState<{ speaker: string; content: string }[]>([]);
  const [answerText, setAnswerText] = useState("");
  const [curatedQuestion, setCuratedQuestion] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{ score: number | null; model?: string; briefReaction: string; improvements?: string[]; shouldFollowUp: boolean } | null>(null);

  // Coding workspace state
  const [language, setLanguage] = useState("python");
  const [sourceCode, setSourceCode] = useState("# Write your solution here\nprint('Hello EdWorld')");
  const [codeOutput, setCodeOutput] = useState<string | null>(null);
  const [runningCode, setRunningCode] = useState(false);

  // Media preview & timer
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/interview/${sessionId}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Session not found");
      setSession(json.session);
      setTranscript(json.transcripts || []);
      const qs: QuestionData[] = Array.isArray(json.session.questions) ? json.session.questions : [];
      if (qs.length > 0) setCurrentQuestion(qs[qs.length - 1]);

      if (json.session.status === "created") {
        await fetch("/api/interview/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ sessionId }),
        });
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load session");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session || (session.mode !== "video" && session.mode !== "voice")) return;
    let stream: MediaStream | null = null;
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: micOn, video: session.mode === "video" && camOn })
        .then((s) => {
          stream = s;
          if (videoRef.current) videoRef.current.srcObject = s;
        })
        .catch(() => {
          // Device permission denied — user can continue in text fallback
        });
    }
    return () => {
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [session, micOn, camOn]);

  const handleNextQuestion = async () => {
    setBusy(true);
    setError(null);
    setLastFeedback(null);
    try {
      const res = await fetch("/api/interview/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ sessionId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate question");
      setCurrentQuestion(json.question);
      setCuratedQuestion(json.model === "curated-practice");
      if (!json.alreadyGenerated) setTranscript((prev) => [...prev, { speaker: "ai_interviewer", content: json.question.text }]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not generate question");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerText.trim() || !currentQuestion) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/interview/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          sessionId,
          questionIndex: currentQuestion.index,
          questionText: currentQuestion.text,
          answerText: answerText.trim(),
          durationSeconds: elapsedSec,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit answer");
      setTranscript((prev) => [...prev, { speaker: "candidate", content: answerText.trim() }]);
      setLastFeedback(json.evaluation);
      setAnswerText("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Answer submission failed");
    } finally {
      setBusy(false);
    }
  };

  const handleFollowUp = async () => {
    if (!currentQuestion) return;
    setBusy(true);
    setError(null);
    try {
      const lastCandidate = [...transcript].reverse().find((t) => t.speaker === "candidate")?.content || "";
      const res = await fetch("/api/interview/follow-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ sessionId, questionText: currentQuestion.text, answerText: lastCandidate }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Follow-up failed");
      setCurrentQuestion({ ...currentQuestion, text: json.followUpQuestion });
      setTranscript((prev) => [...prev, { speaker: "ai_interviewer", content: json.followUpQuestion }]);
      setLastFeedback(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Follow-up failed");
    } finally {
      setBusy(false);
    }
  };

  const handleRunCode = async (submit = false) => {
    setRunningCode(true);
    setCodeOutput(null);
    try {
      const endpoint = submit ? "/api/interview/code/submit" : "/api/interview/code/run";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          sessionId,
          language,
          sourceCode,
          problemTitle: currentQuestion?.codingPrompt?.title || "Coding Challenge",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || json.error || "Execution unavailable");
      setCodeOutput(
        submit
          ? `Submitted! Passed ${json.passedTests}/${json.totalTests} tests.`
          : `Stdout:\n${json.result.stdout || "(empty)"}\n${json.result.stderr ? `Stderr:\n${json.result.stderr}` : ""}`
      );
    } catch (e: unknown) {
      setCodeOutput(e instanceof Error ? e.message : "Code execution error");
    } finally {
      setRunningCode(false);
    }
  };

  const handleCompleteInterview = async () => {
    if (!confirm("End interview and generate your performance report?")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/interview/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ sessionId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not complete interview");
      router.push(`/interviews/results/${sessionId}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to complete");
      setBusy(false);
    }
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-white text-black rounded-2xl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <Link href="/interviews" className="text-sm text-slate-600 hover:text-black inline-flex items-center gap-1">
              <ArrowLeft className="w-4 h-4" /> Dashboard
            </Link>
            {session && (
              <span className="text-sm font-bold text-black">
                {session.target_role} · {session.category}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded bg-slate-100 text-black">
              <Clock className="w-3.5 h-3.5 text-emerald-600" /> {mins}:{secs}
            </span>
            <button
              onClick={handleCompleteInterview}
              disabled={busy}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
            >
              End &amp; Score Interview
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              {/* Active Question Card */}
              <div className="border border-slate-200 rounded-xl p-5 bg-slate-50">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-emerald-700">
                    AI Simulation: {session?.persona}
                  </span>
                  <button
                    onClick={handleNextQuestion}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    {currentQuestion ? "Next Question" : "Generate First Question"}
                  </button>
                </div>
                {currentQuestion ? (
                  <p className="text-base font-semibold text-black leading-relaxed">{currentQuestion.text}</p>
                ) : (
                  <p className="text-sm text-slate-600">Click &ldquo;Generate First Question&rdquo; to begin your interview.</p>
                )}
              </div>

              {/* Coding Workspace when mode === coding */}
              {session?.mode === "coding" && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-black flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-emerald-600" /> Sandboxed Coding Workspace
                    </span>
                    <select value={language} onChange={(e) => setLanguage(e.target.value)} className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white">
                      {["python", "javascript", "typescript", "java", "c", "cpp", "sql"].map((l) => (
                        <option key={l} value={l}>{l.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={10}
                    value={sourceCode}
                    onChange={(e) => setSourceCode(e.target.value)}
                    className="w-full font-mono text-xs p-3 border border-slate-300 rounded-lg bg-slate-50"
                  />
                  <div className="flex gap-2">
                    <button type="button" disabled={runningCode} onClick={() => handleRunCode(false)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">
                      <Play className="w-3.5 h-3.5" /> Run Code
                    </button>
                    <button type="button" disabled={runningCode} onClick={() => handleRunCode(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Submit Solution
                    </button>
                  </div>
                  {codeOutput && (
                    <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-xs overflow-x-auto whitespace-pre-wrap">{codeOutput}</pre>
                  )}
                </div>
              )}

              {/* Answer Form */}
              <form onSubmit={handleSubmitAnswer} className="border border-slate-200 rounded-xl p-4 space-y-3">
                <label className="block text-xs font-semibold text-slate-700">Your Response</label>
                <textarea
                  rows={5}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Type or dictate your structured response (e.g. Situation, Task, Action, Result)..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex items-center justify-between gap-2">
                  {lastFeedback?.shouldFollowUp && (
                    <button type="button" onClick={handleFollowUp} disabled={busy} className="px-3 py-1.5 text-xs font-semibold border border-emerald-600 text-emerald-700 rounded-lg hover:bg-emerald-50">
                      Ask Follow-Up
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy || !currentQuestion || !answerText.trim()}
                    className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" /> Submit Answer
                  </button>
                </div>
              </form>

              {curatedQuestion && <p role="status" className="text-xs text-ink-muted">Curated practice question</p>}
              {lastFeedback && (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-sm">
                  <div className="font-bold text-emerald-900">{lastFeedback.score === null ? "Practice checklist · Unscored" : lastFeedback.model === "project-checklist" ? `Checklist coverage · ${lastFeedback.score}%` : `Instant feedback · Score: ${lastFeedback.score}%`}</div>
                  <p className="text-slate-700 mt-1">{lastFeedback.briefReaction}</p>
                  {lastFeedback.improvements?.map((item) => (
                    <p key={item} className="mt-1">{item}</p>
                  ))}
                </div>
              )}
            </div>

            {/* Right Sidebar: Media Preview & Transcript */}
            <div className="space-y-4">
              {(session?.mode === "video" || session?.mode === "voice") && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  {session.mode === "video" && (
                    <video ref={videoRef} autoPlay muted playsInline className="w-full h-40 bg-slate-900 rounded-lg object-cover" />
                  )}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setMicOn((v) => !v)} className="flex-1 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1">
                      {micOn ? <Mic className="w-3.5 h-3.5 text-emerald-600" /> : <MicOff className="w-3.5 h-3.5 text-red-600" />}
                      {micOn ? "Mic On" : "Muted"}
                    </button>
                    {session.mode === "video" && (
                      <button type="button" onClick={() => setCamOn((v) => !v)} className="flex-1 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg inline-flex items-center justify-center gap-1">
                        {camOn ? <Video className="w-3.5 h-3.5 text-emerald-600" /> : <VideoOff className="w-3.5 h-3.5 text-red-600" />}
                        {camOn ? "Camera On" : "Camera Off"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="font-bold text-black text-sm mb-3">Live Transcript</h3>
                <div className="space-y-2.5 max-h-96 overflow-y-auto text-xs">
                  {transcript.length === 0 ? (
                    <p className="text-slate-500">Transcript will appear here.</p>
                  ) : (
                    transcript.map((t, i) => (
                      <div key={i} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="font-semibold text-black capitalize">{t.speaker.replace("_", " ")}</div>
                        <p className="text-slate-700 mt-0.5">{t.content}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

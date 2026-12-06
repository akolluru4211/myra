"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import type { ResearchPaper } from "@/lib/learn/research-papers";

type HostedPaper = Omit<ResearchPaper, "url" | "pdfUrl"> & { pdfUrl: string };

export default function ResearchLibraryPage({ papers }: { papers: HostedPaper[] }) {
  const { user } = useAuth();
  const owner = user?.uid ?? "guest";
  return <ResearchLibrary key={owner} owner={owner} papers={papers} />;
}

function ResearchLibrary({ owner, papers }: { owner: string; papers: HostedPaper[] }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const [sector, setSector] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [saveError, setSaveError] = useState("");
  const readingListKey = "edworld:research-reading-list:" + owner;

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(readingListKey) ?? "[]");
      if (Array.isArray(stored)) setSaved(stored.filter((id): id is string => typeof id === "string"));
    } catch {
      // Keep the reading list usable if this device has no saved state.
    }
  }, [readingListKey]);

  function toggleSaved(id: string) {
    const next = saved.includes(id) ? saved.filter(value => value !== id) : [...saved, id];
    try {
      localStorage.setItem(readingListKey, JSON.stringify(next));
      setSaved(next);
      setSaveError("");
    } catch {
      setSaveError("Unable to save the reading list on this device.");
    }
  }


  const sectors = Array.from(new Set(papers.flatMap(paper => paper.sectors ?? []))).sort();
  const sectorPapers = papers.filter(paper => !sector || paper.sectors?.includes(sector));
  const topics = Array.from(new Set(sectorPapers.flatMap(paper => paper.topics))).sort();
  const search = query.trim().toLowerCase();
  const visible = sectorPapers.filter(paper => (!savedOnly || saved.includes(paper.id)) && (!topic || paper.topics.includes(topic)) &&
    [paper.title, ...paper.authors, ...paper.topics, ...(paper.sectors ?? [])].some(value => value.toLowerCase().includes(search)));

  return <div className="mx-auto max-w-5xl space-y-7 text-slate-950">
    <header className="space-y-2 border-b border-blue-100 pb-6">
      <Link href="/learn" className="text-sm font-medium text-blue-700 hover:underline">Back to courses</Link>
      <h1 className="text-4xl font-semibold tracking-tight">Research Library</h1>
      <p className="text-slate-700">Read or download original publisher PDFs. Use the study prompts to apply what you read.</p>
    </header>
    <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
      <label className="text-sm font-medium">Search papers
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Title, author, or topic"
          className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" />
      </label>
      <label className="text-sm font-medium">Sector
        <select value={sector} onChange={e => { setSector(e.target.value); setTopic(""); }} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3">
          <option value="">All sectors</option>
          {sectors.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium">Topic
        <select value={topic} onChange={e => setTopic(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3">
          <option value="">All topics</option>
          {topics.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
    </div>
    <div className="flex flex-wrap gap-2" aria-label="Library view">
      <button type="button" aria-pressed={!savedOnly} onClick={() => setSavedOnly(false)} className="min-h-11 rounded-lg border border-blue-200 px-4 text-sm aria-pressed:bg-blue-50 aria-pressed:font-semibold">All papers</button>
      <button type="button" aria-pressed={savedOnly} onClick={() => { setSavedOnly(true); setQuery(""); setSector(""); setTopic(""); }} className="min-h-11 rounded-lg border border-blue-200 px-4 text-sm aria-pressed:bg-blue-50 aria-pressed:font-semibold">
        Reading list ({saved.length})
      </button>
    </div>
    {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
    <p role="status" className="text-sm text-slate-600">{visible.length ? `${visible.length} ${visible.length === 1 ? "paper" : "papers"}` : savedOnly && !saved.length ? "Your reading list is empty. Save a paper to return to it later." : "No papers match your filters."}</p>
    <div className="divide-y divide-blue-100">{visible.map(paper =>
      <PaperEntry key={paper.id} paper={paper} owner={owner} saved={saved.includes(paper.id)} onToggleSaved={() => toggleSaved(paper.id)} />
    )}</div>
  </div>;
}

function PaperEntry({ paper, owner, saved, onToggleSaved }: {
  paper: HostedPaper;
  owner: string;
  saved: boolean;
  onToggleSaved: () => void;
}) {
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("");
  const [myra, setMyra] = useState("");
  const [asking, setAsking] = useState(false);
  const storageKey = "edworld:research-notes:" + owner + ":" + paper.id;

  useEffect(() => {
    try { setNotes(localStorage.getItem(storageKey) ?? ""); } catch { /* Browser storage can be unavailable. */ }
  }, [storageKey]);

  function saveNotes() {
    try {
      localStorage.setItem(storageKey, notes);
      setStatus("Notes saved on this device.");
    } catch {
      setStatus("Browser storage is unavailable. Copy your notes before leaving.");
    }
  }

  async function copyCitation() {
    try {
      await navigator.clipboard.writeText(`${paper.authors.join(", ")} (${paper.year}). ${paper.title}. ${paper.venue}.`);
      setStatus("Citation copied.");
    } catch {
      setStatus("Unable to copy. You can select the citation text above.");
    }
  }

  async function askMyra() {
    setAsking(true);
    try {
      const response = await fetch("/api/edlearn/papers/ask", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paperId: paper.id, question: "Explain the main idea" }) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setMyra(data.answer);
    } catch {
      setMyra("Unable to load the reading guide. Please try again.");
    } finally {
      setAsking(false);
    }
  }

  return <article className="space-y-3 py-6">
    <h2 className="text-xl font-semibold">{paper.title}</h2>
    <p className="text-sm text-slate-700">{paper.authors.join(", ")} · {paper.year}</p>
    <p className="text-sm text-slate-600">{paper.venue} · {paper.license} · Original publisher PDF</p>
    <p className="text-sm font-medium text-blue-800">{paper.sectors?.join(" · ")}</p>
    <p className="text-sm leading-relaxed text-slate-800">{paper.abstract}</p>
    <div className="flex flex-wrap gap-2 text-sm">
      <a href={paper.pdfUrl} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 font-semibold text-white">Read PDF</a>
      <a href={paper.pdfUrl} download className="inline-flex min-h-11 items-center rounded-lg border border-blue-200 px-4 font-medium text-blue-800">Download PDF</a>
      <button type="button" aria-pressed={saved} onClick={onToggleSaved} className="min-h-11 px-3 font-medium text-blue-800 hover:underline">{saved ? "Remove from reading list" : "Save to reading list"}</button>
      <button type="button" onClick={() => void copyCitation()} className="min-h-11 px-3 font-medium text-blue-800 hover:underline">Copy citation</button>
    </div>
    <details className="rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3">
      <summary className="cursor-pointer font-medium">Study prompt and notes</summary>
      <p className="mt-3 text-sm leading-relaxed">{paper.whatYouCanLearn}</p>
      <button type="button" disabled={asking} onClick={() => void askMyra()} className="min-h-11 text-sm font-medium text-blue-800 hover:underline">
        {asking ? "Loading reading guide…" : "Explain the main idea with Myra"}
      </button>
      {myra && <p role="status" className="mb-3 text-sm leading-relaxed">{myra}</p>}
      <label className="block text-sm font-medium">Your notes
        <textarea rows={3} maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)}
          className="mt-1 block w-full rounded-lg border border-blue-200 bg-white p-3" />
      </label>
      <button type="button" onClick={saveNotes} className="min-h-11 text-sm font-medium text-blue-800 hover:underline">Save notes</button>
    </details>
    {status && <p role="status" className="text-sm text-slate-700">{status}</p>}
  </article>;
}

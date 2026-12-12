"use client";

import { useState } from "react";
import Link from "next/link";
import { PROBLEM_DOMAINS, PROBLEM_STATEMENTS_DATA } from "@/lib/projects/problem-statements-data";

export default function ProblemStudio() {
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("");
  const keyword = query.trim().toLowerCase();
  const briefs = PROBLEM_STATEMENTS_DATA.filter((brief) =>
    (!domain || brief.domain === domain) &&
    `${brief.title} ${brief.domain} ${brief.problemStatement} ${brief.techStack.join(" ")}`.toLowerCase().includes(keyword)
  );

  return (
    <section aria-labelledby="problem-studio-heading" className="space-y-4">
      <div>
        <h2 id="problem-studio-heading" className="text-xl font-semibold">Problem Studio</h2>
        <p className="mt-1 text-sm">Choose a real-world problem, build a prototype, and test how it scales.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,auto)]">
        <input aria-label="Search problem briefs" placeholder="Search problem briefs" value={query} onChange={(event) => setQuery(event.target.value)} className="min-h-11 rounded-lg border border-[#e7bf61]/40 px-3" />
        <select aria-label="Filter by sector" value={domain} onChange={(event) => setDomain(event.target.value)} className="min-h-11 rounded-lg border border-[#e7bf61]/40 px-3">
          <option value="">All sectors</option>
          {PROBLEM_DOMAINS.map((sector) => <option key={sector}>{sector}</option>)}
        </select>
      </div>
      <p role="status" className="text-sm">{briefs.length} briefs</p>
      {briefs.length === 0 && <p className="text-sm">No briefs match your filters.</p>}
      <div className="divide-y divide-[#e7bf61]/25 border-y border-[#e7bf61]/25">
        {briefs.map((brief) => (
          <details key={brief.id} className="py-3">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">
              {brief.title}
              <span className="mt-1 block text-sm font-normal">{brief.domain} · {brief.difficulty} · {brief.timeEstimate}</span>
            </summary>
            <div className="space-y-3 pb-3 text-sm leading-relaxed">
              <p className="whitespace-pre-line">{brief.problemStatement}</p>
              <div><h3 className="font-semibold">Build a first version</h3><p>{brief.starterArchitecture}</p></div>
              <div>
                <h3 className="font-semibold">Scaling challenge</h3>
                {brief.scalingChallenge ? <p>{brief.scalingChallenge}</p> : <ul className="list-disc pl-5">{brief.nonFunctionalConstraints.map((item) => <li key={item}>{item}</li>)}</ul>}
              </div>
              <div>
                <h3 className="font-semibold">What to submit and verify</h3>
                <ul className="list-disc pl-5">{[...brief.deliverables, ...(brief.acceptanceCriteria ?? [])].map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
              <Link href={`/edbuild/teams?create=true&problemId=${encodeURIComponent(brief.id)}`} className="btn-primary inline-flex min-h-11 items-center rounded-lg px-4">Build in EdBuild</Link>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

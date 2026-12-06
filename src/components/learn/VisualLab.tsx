"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

const ImmersiveScene = dynamic(() => import("./ImmersiveScene"), {
  ssr: false,
  loading: () => <p role="status">Loading 3D scene…</p>,
});

export default function VisualLab({ topic, steps, question, answer, choices }: {
  topic: string;
  steps: readonly (readonly [string, string])[];
  question: string;
  answer: string;
  choices: readonly [string, string, string];
}) {
  const [sequence, setSequence] = useState<number[]>([]);
  const [feedback, setFeedback] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [showScene, setShowScene] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [saveError, setSaveError] = useState("");
  const complete = sequence.length === steps.length;
  const order = [2, 0, 1];
  const answerOrder = [1, 2, 0];

  async function saveCompletion() {
    setSaveState("saving");
    setSaveError("");
    try {
      const response = await fetch("/api/edlearn/visual-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, sequence, choice }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Completion could not be saved. Try again.");
      }
      setSaveState("saved");
    } catch (error) {
      setSaveState("idle");
      setSaveError(error instanceof Error ? error.message : "Completion could not be saved.");
    }
  }

  return (
    <>
      <section className="space-y-4 border-t border-blue-100 pt-6" aria-labelledby="lab-title">
        <h2 id="lab-title" className="text-xl font-semibold">Build the sequence</h2>
        <p className="text-sm text-slate-700">Choose each step in the order it happens.</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {order.map((index) => (
            <button key={index} type="button" disabled={sequence.includes(index)}
              className="min-h-12 rounded-lg border border-blue-200 bg-white px-3 py-2 text-left text-sm font-semibold hover:bg-blue-50 disabled:bg-blue-50 disabled:text-slate-600"
              onClick={() => {
                if (index !== sequence.length) {
                  setFeedback("Try again. Think about which step needs to happen first.");
                  return;
                }
                setSequence([...sequence, index]);
                setFeedback(index + 1 === steps.length ? "Sequence complete." : steps[index][1]);
              }}>
              {sequence.includes(index) ? `✓ ${index + 1}. ` : ""}{steps[index][0]}
            </button>
          ))}
        </div>
        <p role="status" className="min-h-6 text-sm text-slate-700">{feedback || `${sequence.length} of ${steps.length} steps`}</p>
        {complete && <button type="button" className="min-h-11 text-sm font-semibold text-blue-800" onClick={() => { setSequence([]); setFeedback(""); }}>Play again</button>}
        <div>
          <button type="button" aria-expanded={showScene} onClick={() => setShowScene(!showScene)}
            className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">
            {showScene ? "Close 3D explorer" : "Open 3D or VR explorer"}
          </button>
        </div>
        {showScene && <ImmersiveScene steps={steps} />}
      </section>
      <section className="space-y-4 border-t border-blue-100 pt-6" aria-labelledby="quiz-title">
        <h2 id="quiz-title" className="text-xl font-semibold">Lesson quiz</h2>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">{question}</legend>
          {answerOrder.map((index) => (
            <button key={index} type="button" aria-pressed={choice === index} disabled={choice === 0}
              onClick={() => setChoice(index)}
              className="block min-h-11 w-full rounded-lg border border-blue-200 px-4 py-2 text-left text-sm hover:bg-blue-50 aria-pressed:bg-blue-100">
              {choices[index]}
            </button>
          ))}
        </fieldset>
        <p role="status" className="min-h-6 text-sm text-slate-700">
          {choice === null ? "" : choice === 0 ? `Correct. ${answer}` : "Try another answer."}
        </p>
        {complete && choice === 0 && saveState !== "saved" && (
          <button type="button" disabled={saveState === "saving"} onClick={saveCompletion} className="mr-3 min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">
            {saveState === "saving" ? "Saving…" : "Save completion"}
          </button>
        )}
        {saveState === "saved" && <p role="status" className="text-sm font-semibold text-emerald-800">Completion saved to your dashboard.</p>}
        {saveError && <p role="alert" className="text-sm text-rose-800">{saveError}</p>}
        {choice === 0 && <button type="button" className="min-h-11 text-sm font-semibold text-blue-800" onClick={() => setChoice(null)}>Reset quiz</button>}
      </section>
    </>
  );
}

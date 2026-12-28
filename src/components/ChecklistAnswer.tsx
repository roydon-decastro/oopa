"use client";

import { useState, useTransition } from "react";
import { answerChecklist } from "@/app/applications/checklist-actions";
import type { InspectionKind } from "@/lib/inspection";

/** The renter confirms the checklist, or tells the owner what's different. */
export default function ChecklistAnswer({ applicationId, kind, version, said }: { applicationId: string; kind: InspectionKind; version: number; said: string }) {
  const [note, setNote] = useState(said);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const answer = (agree: boolean) => start(async () => { setError((await answerChecklist(applicationId, kind, version, agree, note))?.error ?? ""); });
  return (
    <div className="mt-3 space-y-3">
      <label className="block"><span className="label">Comment (needed if something is different)</span>
        <textarea className="input" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The bathroom door doesn't lock." /></label>
      {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={pending} onClick={() => answer(true)}>{pending ? "Sending…" : "I confirm this checklist"}</button>
        <button type="button" className="btn-outline" disabled={pending} onClick={() => answer(false)}>Something is different</button>
      </div>
    </div>
  );
}

"use client";

import { startTransition, useActionState, useState } from "react";
import { createIssue, type IssueState } from "@/app/issues/actions";
import IssuePhotoInput from "@/components/IssuePhotoInput";
import { ISSUE_CATEGORIES } from "@/lib/issue";

export default function IssueForm({ units, selected }: { units: { id: string; title: string }[]; selected?: string }) {
  const [state, action, pending] = useActionState<IssueState, FormData>(createIssue, undefined);
  const [busy, setBusy] = useState(false);
  return (
    // onSubmit instead of action, so the answers stay in the form after an error.
    <form className="mt-8 space-y-5" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <label className="block"><span className="label">Place</span>
        <select className="input" name="propertyId" defaultValue={selected ?? units[0].id}>
          {units.map((u) => <option key={u.id} value={u.id}>{u.title}</option>)}
        </select></label>
      <label className="block"><span className="label">What is it about?</span>
        <select className="input" name="category" defaultValue="" required>
          <option value="" disabled>Choose one</option>
          {Object.entries(ISSUE_CATEGORIES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select></label>
      <label className="block"><span className="label">Title</span>
        <input className="input" name="title" required minLength={3} maxLength={120} placeholder="e.g. Kitchen sink is leaking" /></label>
      <label className="block"><span className="label">Details</span>
        <textarea className="input" name="description" rows={5} required maxLength={3000} placeholder="What happened, since when, and when someone can come to check." /></label>
      <IssuePhotoInput onBusy={setBusy} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="urgent" className="mt-1" />
        <span><strong>This is urgent.</strong> It&apos;s a safety risk, or I can&apos;t use the place properly. In an emergency, call 911 first.</span>
      </label>
      {state?.error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending || busy}>{pending ? "Sending…" : busy ? "Preparing photos…" : "Send to the owner"}</button>
    </form>
  );
}

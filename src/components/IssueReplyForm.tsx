"use client";

import { startTransition, useActionState, useState } from "react";
import { replyToIssue, type IssueState } from "@/app/issues/actions";
import IssuePhotoInput from "@/components/IssuePhotoInput";

export default function IssueReplyForm({ id, to }: { id: string; to: string }) {
  const [state, action, pending] = useActionState<IssueState, FormData>(replyToIssue.bind(null, id), undefined);
  const [busy, setBusy] = useState(false);
  return (
    // The key clears the form once a reply is sent, but not after an error.
    <form key={state?.sent ?? 0} className="mt-8 space-y-4 rounded-xl border border-slate-200 p-5"
      onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <label className="block"><span className="label">Reply to {to}</span>
        <textarea className="input" name="body" rows={3} maxLength={3000} /></label>
      <IssuePhotoInput onBusy={setBusy} />
      {state?.error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn" disabled={pending || busy}>{pending ? "Sending…" : busy ? "Preparing photos…" : "Send reply"}</button>
    </form>
  );
}

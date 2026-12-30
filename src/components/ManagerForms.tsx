"use client";

import { useActionState, useState, useTransition } from "react";
import { acceptInvite, removeManager, type ManagerState } from "@/app/manage/actions";

export function InviteForm({ action }: { action: (prev: ManagerState, formData: FormData) => Promise<ManagerState> }) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="mt-4">
      <label className="label" htmlFor="manager-email">Their email address</label>
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-0 flex-1" id="manager-email" name="email" type="email" required placeholder="name@example.com" />
        <button className="btn shrink-0" disabled={pending}>{pending ? "Inviting…" : "Invite"}</button>
      </div>
      {state?.error && <p role="alert" className="mt-3 text-sm text-red-700">{state.error}</p>}
      {state?.invited && <p role="status" className="mt-3 text-sm text-emerald-800">Invitation made for {state.invited}. Their link is in the list above.</p>}
    </form>
  );
}

export function InviteLink({ url, email }: { url: string; email: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <input readOnly value={url} aria-label={`Invitation link for ${email}`} className="input min-w-0 flex-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn-outline shrink-0 px-3 py-1.5 text-sm" onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy link"}</button>
    </div>
  );
}

export function RemoveManager({ id, label, confirm }: { id: string; label: string; confirm: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!asking) return <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="flex flex-wrap items-center gap-3 text-sm">
      <button type="button" className="rounded-md bg-red-600 px-3 py-1.5 text-white" disabled={pending}
        onClick={() => start(async () => setError((await removeManager(id))?.error ?? ""))}>{confirm}</button>
      <button type="button" className="text-slate-600" onClick={() => setAsking(false)}>Keep</button>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </span>
  );
}

export function AcceptInvite({ token }: { token: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="mt-6">
      <button type="button" className="btn" disabled={pending} onClick={() => start(async () => setError((await acceptInvite(token))?.error ?? ""))}>{pending ? "Accepting…" : "Accept and start managing"}</button>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}

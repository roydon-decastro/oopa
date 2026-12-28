"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { agreeInspection, cancelMoveOut, proposeInspection, requestMoveOut, type MoveOutState } from "@/app/applications/move-out-actions";
import { USUAL_NOTICE_DAYS } from "@/lib/inspection";
import { nightsBetween } from "@/lib/stay";

type Slot = { inspectionDate: string; inspectionTime: string };

const Alert = ({ error }: { error?: string }) => error ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null;

function SlotFields({ slot, today }: { slot?: Slot; today: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block"><span className="label">Inspection date</span>
        <input className="input" type="date" name="inspectionDate" required min={today} defaultValue={slot?.inspectionDate} /></label>
      <label className="block"><span className="label">Inspection time</span>
        <input className="input" type="time" name="inspectionTime" required defaultValue={slot?.inspectionTime ?? "10:00"} /></label>
    </div>
  );
}

/** The renter's notice that they're leaving. `current` is filled in when they change one they already sent. */
export function MoveOutRequestForm({ id, owner, today, current }: { id: string; owner: string; today: string; current?: Slot & { moveOutDate: string; reason: string } }) {
  const [state, action, pending] = useActionState<MoveOutState, FormData>(requestMoveOut.bind(null, id), undefined);
  const [date, setDate] = useState(current?.moveOutDate ?? "");
  const notice = date ? nightsBetween(today, date) : null;
  return (
    // onSubmit instead of action, so the answers stay in the form after an error.
    <form className="mt-6 space-y-5" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <label className="block"><span className="label">When are you moving out?</span>
        <input className="input max-w-56" type="date" name="moveOutDate" required min={today} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {notice != null && notice >= 0 && notice < USUAL_NOTICE_DAYS && (
        <p role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          That&apos;s {notice === 0 ? "today" : `${notice} day${notice === 1 ? "" : "s"} from now`}. Many leases ask for {USUAL_NOTICE_DAYS} days&apos; notice, and leaving before the lease ends can affect your deposit. Check your contract, or call {owner} first.
        </p>
      )}
      <div>
        <p className="font-medium">Move-out inspection</p>
        <p className="mb-3 text-sm text-slate-600">Pick a time you can both walk through the unit, ideally once it&apos;s empty. {owner} can agree or propose another time.</p>
        <SlotFields slot={current} today={today} />
      </div>
      <label className="block"><span className="label">Message to {owner} (optional)</span>
        <textarea className="input" name="reason" rows={3} maxLength={1000} defaultValue={current?.reason} placeholder="e.g. My lease ends that day and I found a place closer to work." /></label>
      <Alert error={state?.error} />
      <button className="btn" disabled={pending}>{pending ? "Sending…" : current ? "Send the change" : "Send to the owner"}</button>
    </form>
  );
}

/** The owner proposes another inspection time. */
export function ProposeForm({ id, slot, today }: { id: string; slot: Slot; today: string }) {
  const [state, action, pending] = useActionState<MoveOutState, FormData>(proposeInspection.bind(null, id), undefined);
  return (
    <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <SlotFields slot={slot} today={today} />
      <label className="block"><span className="label">Message (optional)</span>
        <input className="input" name="ownerNote" maxLength={1000} placeholder="e.g. I'm only free on weekends." /></label>
      <Alert error={state?.error} />
      <button className="btn-outline" disabled={pending}>{pending ? "Sending…" : "Propose this time"}</button>
    </form>
  );
}

export function AgreeButton({ id, slot, label }: { id: string; slot: Slot; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      <button type="button" className="btn" disabled={pending} onClick={() => start(async () => { setError((await agreeInspection(id, slot.inspectionDate, slot.inspectionTime))?.error ?? ""); })}>
        {pending ? "Saving…" : `Agree to ${label}`}
      </button>
      <Alert error={error} />
    </div>
  );
}

export function CancelMoveOut({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");
  if (!sure) return <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => setSure(true)}>I&apos;m not moving out anymore</button>;
  return (
    <div className="space-y-2 text-sm">
      <p>Cancel your move-out? The owner may already have found another renter, so call them first.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="rounded-md bg-red-600 px-3 py-1.5 text-white" disabled={pending} onClick={() => start(async () => { setError((await cancelMoveOut(id))?.error ?? ""); })}>Yes, cancel it</button>
        <button type="button" className="text-slate-600 hover:underline" onClick={() => setSure(false)}>Go back</button>
      </div>
      <Alert error={error} />
    </div>
  );
}

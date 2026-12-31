"use client";

import { useActionState } from "react";
import { blockDates, type BookingState } from "@/app/bookings/actions";

/** Close dates on a bed and breakfast unit: booked on another site, repairs, personal use. */
export default function BlockDatesForm({ units, today }: { units: { id: string; title: string }[]; today: string }) {
  const [state, action, pending] = useActionState<BookingState, FormData>(blockDates, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm">
      <div className="w-full">
        <h2 className="subsection-title">Block dates</h2>
        <p className="text-slate-600">For nights booked on another site, repairs or your own use. Guests can&apos;t book them.</p>
      </div>
      <label className="min-w-48 flex-1"><span className="label">Unit</span>
        <select className="input" name="propertyId">{units.map((u) => <option key={u.id} value={u.id}>{u.title}</option>)}</select></label>
      <label><span className="label">First night</span><input className="input" type="date" name="from" min={today} required /></label>
      <label><span className="label">Last night</span><input className="input" type="date" name="to" min={today} required /></label>
      <label><span className="label">Note to yourself (optional)</span><input className="input" name="note" maxLength={200} placeholder="e.g. Airbnb guest" /></label>
      <button className="btn-outline" disabled={pending}>{pending ? "Blocking…" : "Block dates"}</button>
      {state?.error && <p role="alert" className="w-full text-red-700">{state.error}</p>}
      {state?.saved && <p role="status" className="w-full text-emerald-700">Dates blocked.</p>}
    </form>
  );
}

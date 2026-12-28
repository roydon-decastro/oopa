"use client";

import { useState, useTransition } from "react";
import { confirmBillPaid, markBillPaid, reopenBill, unmarkBillPaid } from "@/app/bills/actions";
import type { BillStatus } from "@/lib/bill";
import { formatPHP2 } from "@/lib/utilities";

/** The buttons under a bill's status: the renter marks it paid, the owner confirms. `mine`: this renter made the mark. */
export default function BillActions({ id, status, totalPhp, isOwner, mine }: { id: string; status: BillStatus; totalPhp: number; isOwner: boolean; mine: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const run = (action: () => Promise<{ error: string } | undefined>) => start(async () => { setError((await action())?.error ?? ""); });
  const open = status === "unpaid" || status === "overdue";
  const button = (label: string, action: () => Promise<{ error: string } | undefined>, main = false) => (
    <button type="button" className={`${main ? "btn" : "btn-outline"} px-3 py-1.5 text-sm`} disabled={pending} onClick={() => run(action)}>{label}</button>
  );

  return (
    <div>
      {!isOwner && open && (
        <label className="mb-3 block max-w-md">
          <span className="label">How you paid <span className="font-normal text-slate-500">(optional)</span></span>
          <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. GCash, reference 1234 567 890" />
        </label>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {!isOwner && open && button(`I've paid ${formatPHP2(totalPhp)}`, () => markBillPaid(id, totalPhp, note), true)}
        {!isOwner && status === "marked" && mine && button("Undo, I haven't paid yet", () => unmarkBillPaid(id))}
        {isOwner && open && button("Record as paid", () => confirmBillPaid(id, totalPhp))}
        {isOwner && status === "marked" && button("Confirm payment received", () => confirmBillPaid(id, totalPhp), true)}
        {isOwner && status === "marked" && button("Not received", () => reopenBill(id))}
        {isOwner && status === "paid" && button("Undo, not paid", () => reopenBill(id))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

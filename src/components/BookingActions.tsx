"use client";

import { useState, useTransition } from "react";
import { cancelBooking, confirmBooking, declineBooking, unblockDates, type BookingState } from "@/app/bookings/actions";

type Action = "confirm" | "decline" | "cancel" | "unblock";
const RUN: Record<Action, (id: string) => Promise<BookingState>> = { confirm: confirmBooking, decline: declineBooking, cancel: cancelBooking, unblock: unblockDates };
const LABEL: Record<Action, string> = { confirm: "Confirm booking", decline: "Decline", cancel: "Cancel booking", unblock: "Unblock" };
const STYLE: Record<Action, string> = {
  confirm: "btn px-3 py-1.5", decline: "btn-outline px-3 py-1.5", cancel: "px-2 py-1.5 text-red-700 hover:underline", unblock: "text-emerald-700 underline",
};

/** Buttons for a booking. Cancelling asks once more, because it frees the dates. */
export default function BookingActions({ id, actions }: { id: string; actions: Action[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const run = (a: Action) => start(async () => { setAsking(false); setError((await RUN[a](id))?.error ?? ""); });
  if (!actions.length) return null;
  return (
    <div className="text-sm print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        {asking ? (
          <>
            <span>Cancel this booking and free the dates?</span>
            <button type="button" className="rounded-md bg-red-600 px-3 py-1.5 text-white" disabled={pending} onClick={() => run("cancel")}>Yes, cancel it</button>
            <button type="button" className="text-slate-600 underline" onClick={() => setAsking(false)}>Keep it</button>
          </>
        ) : actions.map((a) => (
          <button key={a} type="button" className={STYLE[a]} disabled={pending} onClick={() => (a === "cancel" ? setAsking(true) : run(a))}>{LABEL[a]}</button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 rounded-md bg-red-50 px-3 py-2 text-red-700">{error}</p>}
    </div>
  );
}

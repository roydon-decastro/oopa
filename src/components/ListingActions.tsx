"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { adjustBeds, deleteProperty, postOccupied, setStatus } from "@/app/dashboard/actions";
import { todayPH } from "@/lib/stay";
import CopyApplyLink from "./CopyApplyLink";

type Status = "draft" | "active" | "rented" | "archived";

export default function ListingActions({ id, status, isOwner, beds, bnb = false, vacantFrom = null }: { id: string; status: Status; isOwner: boolean; bnb?: boolean; vacantFrom?: string | null; beds?: { total: number; taken: number } | null }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [posting, setPosting] = useState(false);
  const [freeOn, setFreeOn] = useState(vacantFrom ?? "");
  const post = (date: string) => start(async () => {
    const e = (await postOccupied(id, date))?.error ?? "";
    setError(e);
    if (!e) setPosting(false);
  });
  // Whole units, or rooms where every bed is taken. Other rooms are listed already while they have a free bed.
  const canPost = !bnb && (status === "active" || status === "rented") && (!beds || beds.taken >= beds.total);
  const run = (fn: () => Promise<void>) => start(fn);

  const toggles: [Status, string][] =
    beds && (status === "active" || status === "rented") ? [["draft", "Unpublish"]]
    : bnb && status === "active" ? [["draft", "Unpublish"]]
    : status === "active" ? [["rented", "Mark occupied"], ["draft", "Unpublish"]]
    : status === "rented" ? [["active", "Relist"], ["archived", "Archive"]]
    : beds || bnb ? [["active", "Publish"]]
    : [["active", "Publish"], ["rented", "Mark occupied"]];

  return (
    <div className={`flex flex-wrap gap-2 text-sm sm:max-w-xs sm:justify-end lg:max-w-md ${pending ? "opacity-50" : ""}`}>
      <Link href={`/dashboard/properties/${id}/edit`} className="btn-outline px-3 py-1.5">Edit</Link>
      <Link href={`/dashboard/properties/${id}/managers`} className="btn-outline px-3 py-1.5">Managers</Link>
      {status !== "archived" && !bnb && <CopyApplyLink propertyId={id} compact />}
      {beds && (
        <span className="flex items-center gap-1 rounded-md border border-slate-300 px-2">
          <button className="px-1 disabled:opacity-40" aria-label="One less bed taken" disabled={pending || beds.taken <= 0}
            onClick={() => run(() => adjustBeds(id, -1))}>−</button>
          <span className="whitespace-nowrap">{beds.taken}/{beds.total} beds taken</span>
          <button className="px-1 disabled:opacity-40" aria-label="One more bed taken" disabled={pending || beds.taken >= beds.total}
            onClick={() => run(() => adjustBeds(id, 1))}>+</button>
        </span>
      )}
      {toggles.map(([s, label]) => (
        <button key={s} className="btn-outline px-3 py-1.5" disabled={pending} onClick={() => run(() => setStatus(id, s))}>
          {label}
        </button>
      ))}
      {canPost && (posting ? (
        <span className="flex flex-wrap items-center gap-2 rounded-md border border-slate-300 p-2">
          <label className="flex items-center gap-2">Occupied, available from
            <input className="input w-36 py-1" type="date" min={todayPH()} value={freeOn} onChange={(e) => setFreeOn(e.target.value)} /></label>
          <button className="btn px-3 py-1" disabled={pending || !freeOn} onClick={() => post(freeOn)}>Post</button>
          <button className="text-slate-500" onClick={() => setPosting(false)}>Cancel</button>
        </span>
      ) : (
        <button className="btn-outline px-3 py-1.5" disabled={pending} onClick={() => setPosting(true)}>{status === "rented" && vacantFrom ? "Change date" : "Occupied, available from…"}</button>
      ))}
      {status === "rented" && vacantFrom && <button className="btn-outline px-3 py-1.5" disabled={pending} onClick={() => post("")}>Hide from renters</button>}
      {!isOwner ? null : confirming ? (
        <span className="flex items-center gap-2">
          <button className="rounded-md bg-red-600 px-3 py-1.5 text-white" disabled={pending}
            onClick={() => start(async () => { setError((await deleteProperty(id))?.error ?? ""); setConfirming(false); })}>Confirm delete</button>
          <button className="text-slate-500" onClick={() => setConfirming(false)}>Cancel</button>
        </span>
      ) : (
        <button className="px-2 py-1.5 text-red-700 hover:underline" onClick={() => setConfirming(true)}>Delete</button>
      )}
      {error && <p role="alert" className="w-full text-red-700">{error}</p>}
    </div>
  );
}

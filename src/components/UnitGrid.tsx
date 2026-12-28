"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { addFloors, addUnit, deleteUnits, postOccupiedUnits, removeTopFloor, setUnitsNightly, setUnitsRent, setUnitsStatus, type BuildingFormState } from "@/app/dashboard/buildings/actions";
import { formatPHP } from "@/lib/format";
import { shortDate, todayPH } from "@/lib/stay";
import { adjustBeds } from "@/app/dashboard/actions";

type Unit = {
  id: string;
  unitLabel: string | null;
  floor: number | null;
  status: "draft" | "active" | "rented" | "archived";
  /** Occupied, but shown to renters with this date. */
  vacantFrom: string | null;
  removed?: boolean;
  commercial: boolean;
  bnb: boolean;
  nightlyRatePhp: number | null;
  bookingRequests: number;
  monthlyRentPhp: number;
  bedrooms: number;
  pending: number;
  bedsTotal: number | null;
  bedsTaken: number;
};

const STYLE: Record<Unit["status"], string> = {
  active: "border-emerald-300 bg-emerald-50",
  rented: "border-blue-300 bg-blue-50",
  draft: "border-slate-200 bg-white",
  archived: "border-dashed border-slate-300 bg-slate-100 opacity-70",
};
const LABEL: Record<Unit["status"], string> = { active: "Vacant · listed", rented: "Occupied", draft: "Not listed", archived: "Not for rent" };
const BNB_LABEL: Record<Unit["status"], string> = { active: "Open for bookings", rented: "Occupied", draft: "Not listed", archived: "Not for rent" };
const DORM_LABEL: Record<Unit["status"], string> = { active: "Has free beds · listed", rented: "Full", draft: "Not listed", archived: "Not for rent" };

export default function UnitGrid({ buildingId, units, floorCount, dorm = false }: { buildingId: string; units: Unit[]; floorCount: number; dorm?: boolean }) {
  const word = dorm ? "room" : "unit";
  const [selected, setSelected] = useState<string[]>([]);
  const [rent, setRent] = useState("");
  const [freeOn, setFreeOn] = useState("");
  const [nightly, setNightly] = useState("");
  const [pending, start] = useTransition();
  const [addState, addAction, adding] = useActionState(
    (prev: BuildingFormState, fd: FormData) => addUnit(buildingId, prev, fd),
    undefined,
  );

  const [floorState, floorAction, addingFloor] = useActionState(
    (prev: BuildingFormState, fd: FormData) => addFloors(buildingId, prev, fd),
    undefined,
  );
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState("");

  // Every floor of the building, including ones with no units (e.g. parking).
  const top = Math.max(floorCount, 1, ...units.map((u) => u.floor ?? 1));
  const floors = Array.from({ length: top }, (_, i) => top - i);
  // Units marked "not for rent" stay on record but don't count towards totals or occupancy.
  const rentable = units.filter((u) => u.status !== "archived");
  const shops = rentable.filter((u) => u.commercial);
  // Bed and breakfast units are booked by the night, so they stay out of the monthly occupancy figures.
  const stays = rentable.filter((u) => u.bnb).length;
  const monthly = rentable.length - stays;
  const nameOf = (u: Unit) => `${u.commercial ? "unit" : word} ${u.unitLabel}`;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleFloor = (f: number) => {
    const ids = units.filter((u) => (u.floor ?? 1) === f).map((u) => u.id);
    const all = ids.every((id) => selected.includes(id));
    setSelected((s) => (all ? s.filter((x) => !ids.includes(x)) : [...new Set([...s, ...ids])]));
  };
  const bulk = (fn: () => Promise<void>) => start(async () => { setNotice(""); setConfirming(false); await fn(); setSelected([]); });
  const remove = () => bulk(async () => {
    const { deleted, kept } = await deleteUnits(buildingId, selected);
    setNotice([
      deleted ? `Deleted ${deleted} unit${deleted === 1 ? "" : "s"}.` : "",
      kept.length ? `Kept ${kept.join(", ")}: occupied, or with applications, bookings or meter readings on record. Mark ${kept.length === 1 ? "it" : "them"} “Not for rent” instead to hide ${kept.length === 1 ? "it" : "them"} and keep the records.` : "",
    ].filter(Boolean).join(" "));
  });
  const postOccupied = () => bulk(async () => {
    const { error, posted, skipped } = await postOccupiedUnits(buildingId, selected, freeOn);
    if (!error) setFreeOn("");
    setNotice(error ?? [
      posted ? `${posted} ${word}${posted === 1 ? " is" : "s are"} marked occupied and shown to renters as available from ${shortDate(freeOn)}.` : "",
      skipped.length ? `Skipped ${skipped.join(", ")}: bed and breakfast, or a room that still has free beds.` : "",
    ].filter(Boolean).join(" "));
  });
  const useAsBnb = () => bulk(async () => {
    const { changed, skipped } = await setUnitsNightly(buildingId, selected, Number(nightly));
    setNightly("");
    setNotice([
      changed ? `${changed} unit${changed === 1 ? " is" : "s are"} now bed and breakfast. Click a unit to set its check-in times, fees and house rules, and list it to open bookings.` : "",
      skipped.length ? `Skipped ${skipped.join(", ")}: occupied, rented per bed, or commercial.` : "",
    ].filter(Boolean).join(" "));
  });
  const counts = {
    vacant: units.filter((u) => u.status === "active" && !u.bnb).length,
    occupied: units.filter((u) => u.status === "rented").length,
    draft: units.filter((u) => u.status === "draft").length,
  };

  const beds = rentable.reduce((n, u) => n + (u.bedsTotal ?? 0), 0);
  const bedsTaken = rentable.reduce((n, u) => n + (u.bedsTotal != null ? Math.min(u.bedsTaken, u.bedsTotal) : 0), 0);
  const bedsListed = units.filter((u) => u.status === "active" && u.bedsTotal != null)
    .reduce((n, u) => n + Math.max(0, (u.bedsTotal ?? 0) - u.bedsTaken), 0);

  return (
    <div>
      {dorm ? (
      <div className="flex flex-wrap gap-3 text-sm">
        <Stat label="Rooms" value={rentable.length - shops.length - stays} />
        {shops.length > 0 && <Stat label="Commercial" value={shops.length} />}
        {stays > 0 && <Stat label="Bed & breakfast" value={stays} />}
        <Stat label="Beds" value={beds} />
        <Stat label="Beds taken" value={bedsTaken} tone="text-blue-800" />
        <Stat label="Free beds listed" value={bedsListed} tone="text-emerald-800" />
        <Stat label="Occupancy" value={beds ? `${Math.round((bedsTaken / beds) * 100)}%` : "–"} />
      </div>
      ) : (
      <div className="flex flex-wrap gap-3 text-sm">
        <Stat label="Units" value={rentable.length} />
        {shops.length > 0 && <Stat label="Commercial" value={shops.length} />}
        {stays > 0 && <Stat label="Bed & breakfast" value={stays} />}
        <Stat label="Occupied" value={counts.occupied} tone="text-blue-800" />
        <Stat label="Vacant & listed" value={counts.vacant} tone="text-emerald-800" />
        <Stat label="Not listed" value={counts.draft} tone="text-slate-600" />
        <Stat label="Occupancy" value={monthly ? `${Math.round((counts.occupied / monthly) * 100)}%` : "–"} />
      </div>
      )}

      <div className={`sticky top-0 z-10 mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm ${pending ? "opacity-60" : ""}`}>
        {selected.length === 0 ? (
          <span className="text-slate-500">Tip: tick {word}s (or a whole floor) to update them together.</span>
        ) : (
          <>
            <strong>{selected.length} selected</strong>
            <button className="btn px-3 py-1.5" disabled={pending} onClick={() => bulk(() => setUnitsStatus(buildingId, selected, "active"))}>List as vacant</button>
            <button className="btn-outline px-3 py-1.5" disabled={pending} onClick={() => bulk(() => setUnitsStatus(buildingId, selected, "rented"))}>{dorm ? "Mark full" : "Mark occupied"}</button>
            <button className="btn-outline px-3 py-1.5" disabled={pending} onClick={() => bulk(() => setUnitsStatus(buildingId, selected, "draft"))}>Unlist</button>
            <button className="btn-outline px-3 py-1.5" disabled={pending} title="Hides it from renters and leaves it out of your unit count. Its records are kept."
              onClick={() => bulk(() => setUnitsStatus(buildingId, selected, "archived"))}>Not for rent</button>
            <span className="flex items-center gap-1">
              <input className="input w-28 py-1.5" type="number" min={1} placeholder={dorm ? "₱ per bed" : "Rent ₱"} value={rent} onChange={(e) => setRent(e.target.value)} />
              <button className="btn-outline px-3 py-1.5" disabled={pending || !(Number(rent) > 0)}
                onClick={() => bulk(async () => { await setUnitsRent(buildingId, selected, Number(rent)); setRent(""); })}>Set rent</button>
            </span>
            <label className="flex items-center gap-1">
              <span className="whitespace-nowrap">Occupied, available from</span>
              <input className="input w-36 py-1.5" type="date" min={todayPH()} value={freeOn} onChange={(e) => setFreeOn(e.target.value)} />
              <button type="button" className="btn-outline px-3 py-1.5" disabled={pending || !freeOn} onClick={postOccupied}>Post</button>
            </label>
            <span className="flex items-center gap-1">
              <input className="input w-28 py-1.5" type="number" min={1} placeholder="₱ per night" aria-label="Price per night" value={nightly} onChange={(e) => setNightly(e.target.value)} />
              <button className="btn-outline px-3 py-1.5" disabled={pending || !(Number(nightly) > 0)} onClick={useAsBnb}>Use as B&amp;B</button>
            </span>
            {confirming ? (
              <span className="flex items-center gap-2">
                <button className="rounded-md bg-red-600 px-3 py-1.5 text-white" disabled={pending} onClick={remove}>Yes, delete {selected.length}</button>
                <button className="text-slate-600 hover:underline" onClick={() => setConfirming(false)}>Cancel</button>
              </span>
            ) : (
              <button className="px-2 py-1.5 text-red-700 hover:underline" disabled={pending} onClick={() => setConfirming(true)}>Delete</button>
            )}
            <button className="text-slate-500 hover:underline" onClick={() => { setSelected([]); setConfirming(false); }}>Clear</button>
            {confirming && <span className="w-full text-slate-600">Deleting can&apos;t be undone. Use it for {word}s that don&apos;t exist; use “Not for rent” to keep one on record but hidden.</span>}
          </>
        )}
      </div>

      {notice && <p role="status" className="mt-3 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">{notice}</p>}

      <div className="mt-4 space-y-4">
        {floors.map((f) => !units.some((u) => (u.floor ?? 1) === f) ? (
          <div key={f} className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 p-3 text-sm">
            <span className="font-semibold">Floor {f}</span>
            <span className="text-slate-500">No {word}s on this floor</span>
            {f === top && f > 1 && (
              <button type="button" className="text-red-700 hover:underline" disabled={pending} onClick={() => bulk(() => removeTopFloor(buildingId))}>Remove floor {f}</button>
            )}
          </div>
        ) : (
          <div key={f} className="rounded-xl border border-slate-200 p-3">
            <label className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" className="size-4 accent-emerald-700"
                checked={units.filter((u) => (u.floor ?? 1) === f).every((u) => selected.includes(u.id))}
                onChange={() => toggleFloor(f)} />
              Floor {f}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {units.filter((u) => (u.floor ?? 1) === f).map((u) => (
                <div key={u.id} className={`relative rounded-lg border p-3 ${STYLE[u.status]} ${selected.includes(u.id) ? "ring-2 ring-emerald-600" : ""}`}>
                  <input type="checkbox" aria-label={`Select ${nameOf(u)}`} className="absolute right-2 top-2 size-4 accent-emerald-700"
                    checked={selected.includes(u.id)} onChange={() => toggle(u.id)} />
                  <Link href={`/dashboard/properties/${u.id}/edit`} className="block">
                    <p className="text-lg font-bold">{u.unitLabel}</p>
                    {u.commercial && <p className="mb-0.5 w-fit rounded bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-800">Commercial</p>}
                    {u.bnb && <p className="mb-0.5 w-fit rounded bg-orange-100 px-1.5 py-0.5 text-xs font-medium text-orange-800">Bed &amp; breakfast</p>}
                    <p className="text-xs font-medium text-slate-600">{u.removed ? "Taken down by Oopa" : (u.bnb ? BNB_LABEL : u.bedsTotal != null ? DORM_LABEL : LABEL)[u.status]}</p>
                    {u.vacantFrom && !u.removed && (u.vacantFrom > todayPH()
                      ? <p className="text-xs font-medium text-sky-800">Listed · free {shortDate(u.vacantFrom)}</p>
                      : <p className="text-xs font-medium text-amber-800">Listed · was due free {shortDate(u.vacantFrom)}</p>)}
                    <p className="mt-1 text-sm">{formatPHP(u.bnb ? u.nightlyRatePhp ?? 0 : u.monthlyRentPhp)}{u.bnb && <span className="text-xs text-slate-500">/night</span>}{u.bedsTotal != null && <span className="text-xs text-slate-500">/bed</span>}</p>
                    {u.bedsTotal == null && !u.commercial && <p className="text-xs text-slate-500">{u.bedrooms === 0 ? "Studio" : `${u.bedrooms} BR`}</p>}
                  </Link>
                  {u.bedsTotal != null && (
                    <div className="mt-1 flex items-center gap-1 text-xs">
                      <button type="button" aria-label={`One less bed taken in room ${u.unitLabel}`} disabled={pending || u.bedsTaken <= 0}
                        className="size-6 rounded border border-slate-300 bg-white disabled:opacity-40"
                        onClick={() => start(() => adjustBeds(u.id, -1))}>−</button>
                      <span className="min-w-16 text-center font-medium">{u.bedsTaken}/{u.bedsTotal} beds</span>
                      <button type="button" aria-label={`One more bed taken in room ${u.unitLabel}`} disabled={pending || u.bedsTaken >= u.bedsTotal}
                        className="size-6 rounded border border-slate-300 bg-white disabled:opacity-40"
                        onClick={() => start(() => adjustBeds(u.id, 1))}>+</button>
                    </div>
                  )}
                  {u.bookingRequests > 0 && (
                    <Link href={`/dashboard/bookings?property=${u.id}`} className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      {u.bookingRequests} booking request{u.bookingRequests > 1 ? "s" : ""}
                    </Link>
                  )}
                  {u.pending > 0 && (
                    <Link href={`/dashboard/applications?property=${u.id}`}
                      className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      {u.pending} new application{u.pending > 1 ? "s" : ""}
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <form action={addAction} className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-slate-300 p-4 text-sm">
        <span className="w-full font-semibold">Add a {word}</span>
        <label><span className="label">{dorm ? "Room number" : "Unit number"}</span><input className="input w-28" name="unitLabel" required placeholder="e.g. 106" /></label>
        <label><span className="label">Floor</span><input className="input w-20" name="floor" type="number" min={1} required defaultValue={top} /></label>
        <label><span className="label">Rent ₱ (optional)</span><input className="input w-32" name="rent" type="number" min={1} placeholder="Copied" /></label>
        <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="commercial" className="size-4 accent-emerald-700" /> Commercial</label>
        <button className="btn-outline" disabled={adding}>{adding ? "Adding…" : `Add ${word}`}</button>
        {addState?.error && <span className="w-full text-red-700">{addState.error}</span>}
        <span className="w-full text-xs text-slate-500">New {word}s copy rent{dorm ? ", beds" : ""} and size from a similar {word} and start as not listed. The first commercial unit needs a rent.</span>
      </form>

      <form action={floorAction} className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-slate-300 p-4 text-sm">
        <span className="w-full font-semibold">Add floors on top (next is floor {top + 1})</span>
        <label><span className="label">Floors to add</span><input className="input w-24" name="count" type="number" min={1} max={50} required defaultValue={1} /></label>
        <label><span className="label">{dorm ? "Rooms" : "Units"} per floor</span><input className="input w-24" name="units" type="number" min={0} max={40} required defaultValue={units.filter((u) => u.floor === top && !u.commercial).length || 1} /></label>
        <label><span className="label">Rent ₱ (optional)</span><input className="input w-32" name="rent" type="number" min={1} placeholder="Copied" /></label>
        <label><span className="label">Commercial per floor</span><input className="input w-24" name="commercial" type="number" min={0} max={40} required defaultValue={0} /></label>
        <label><span className="label">Commercial rent ₱</span><input className="input w-32" name="commercialRent" type="number" min={1} placeholder="Copied" /></label>
        <button className="btn-outline" disabled={addingFloor}>{addingFloor ? "Adding…" : "Add floors"}</button>
        {floorState?.error && <span className="w-full text-red-700">{floorState.error}</span>}
      </form>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="min-w-24 rounded-lg border border-slate-200 px-4 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { addDays, nightsBetween, nightsLabel, quoteFor, stayProblem, type StayTermsData, type Taken } from "@/lib/stay";
import StayPrice from "./StayPrice";

type Props = {
  propertyId: string; nightlyRatePhp: number; terms: StayTermsData; taken: Taken[]; today: string; availableFrom: string | null;
  /** The owner sees the calendar, but can't book their own place. */
  canBook: boolean; signedIn: boolean;
};

/** Pick dates on a bed and breakfast listing, see the price, and go on to book. */
export default function BookingWidget({ propertyId, nightlyRatePhp, terms, taken, today, availableFrom, canBook, signedIn }: Props) {
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(1);
  const [month, setMonth] = useState((availableFrom && availableFrom > today ? availableFrom : today).slice(0, 7));

  const first = availableFrom && availableFrom > today ? availableFrom : today;
  const isTaken = (d: string) => taken.some((t) => d >= t.checkIn && d < t.checkOut);
  // While choosing a check-out, the day another guest arrives is still a valid day to leave.
  const choosingOut = !!checkIn && !checkOut;
  const usable = (d: string) => d >= first && (!isTaken(d) || (choosingOut && d > checkIn && !taken.some((t) => t.checkIn < d && t.checkOut > checkIn)));
  const pick = (d: string) => {
    if (choosingOut && d > checkIn) setCheckOut(d);
    else { setCheckIn(d); setCheckOut(""); }
  };
  const [y, m] = month.split("-").map(Number);
  const shift = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  const days = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();

  const problem = checkIn && checkOut ? stayProblem({ checkIn, checkOut }, terms, taken, { today, availableFrom }) : null;
  const ready = !!checkIn && !!checkOut && !problem;
  const next = `/listings/${propertyId}/book?in=${checkIn}&out=${checkOut}&guests=${guests}`;
  const label = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-PH", { dateStyle: "long", timeZone: "UTC" });

  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" className="rounded-full px-2 py-1 hover:bg-slate-100 disabled:opacity-30" aria-label="Previous month" disabled={month <= today.slice(0, 7)} onClick={() => shift(-1)}>←</button>
        <p className="font-semibold" aria-live="polite">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
        <button type="button" className="rounded-full px-2 py-1 hover:bg-slate-100 disabled:opacity-30" aria-label="Next month" disabled={month >= addDays(today, 365).slice(0, 7)} onClick={() => shift(1)}>→</button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-sm">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} aria-hidden className="text-xs text-slate-500">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={i} />)}
        {days.map((d) => {
          const end = d === checkIn || d === checkOut;
          const between = !!checkOut && d > checkIn && d < checkOut;
          return (
            <button key={d} type="button" disabled={!usable(d)} onClick={() => pick(d)} aria-pressed={end}
              aria-label={`${label(d)}${d >= first && isTaken(d) ? ", booked" : ""}`}
              className={`h-9 ${end ? "rounded-md bg-emerald-700 font-semibold text-white" : between ? "bg-emerald-100" : "rounded-md enabled:hover:bg-emerald-50"} disabled:text-slate-300 ${isTaken(d) && !end ? "line-through" : ""}`}>
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {choosingOut ? "Now choose your check-out date." : "Choose your check-in date, then your check-out date. Crossed-out nights are booked."}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="block"><span className="label">Check-in</span>
          <input className="input px-2 text-sm" type="date" aria-label="Check-in" min={first} value={checkIn}
            onChange={(e) => { setCheckIn(e.target.value); if (e.target.value) setMonth(e.target.value.slice(0, 7)); if (checkOut && checkOut <= e.target.value) setCheckOut(""); }} /></label>
        <label className="block"><span className="label">Check-out</span>
          <input className="input px-2 text-sm" type="date" aria-label="Check-out" min={checkIn ? addDays(checkIn, 1) : first} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></label>
        <label className="col-span-2 block"><span className="label">Guests, including children</span>
          <select className="input" aria-label="Guests" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
            {Array.from({ length: terms.maxGuests }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select></label>
      </div>

      {problem && <p role="alert" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{problem}</p>}
      {ready && <div className="mt-4"><StayPrice quote={quoteFor(nightsBetween(checkIn, checkOut), nightlyRatePhp, terms)} /></div>}
      {canBook && (ready ? (
        <Link href={signedIn ? next : `/signup?next=${encodeURIComponent(next)}`} className="btn mt-4 w-full">
          {signedIn ? `Book ${nightsLabel(nightsBetween(checkIn, checkOut))}` : "Sign up to book"}
        </Link>
      ) : <button type="button" className="btn mt-4 w-full" disabled>Choose your dates</button>)}
      {canBook && ready && !signedIn && <Link href={`/login?next=${encodeURIComponent(next)}`} className="mt-2 block text-center text-sm text-emerald-700 underline">I already have an account</Link>}
      {canBook && <p className="mt-2 text-center text-xs text-slate-500">You won&apos;t pay on Athom. The host confirms your dates first.</p>}
    </div>
  );
}

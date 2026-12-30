import Link from "next/link";
import { and, asc, inArray, isNull, ne, or } from "drizzle-orm";
import BlockDatesForm from "@/components/BlockDatesForm";
import BookingActions from "@/components/BookingActions";
import { db } from "@/db";
import { booking, property } from "@/db/schema";
import { manages } from "@/lib/manage";
import { requireOwner } from "@/lib/session";
import { formatPHP } from "@/lib/format";
import { addDays, bookingLabel, nightsLabel, shortDate, todayPH, type GuestFormData, type StayQuote } from "@/lib/stay";

export const metadata = { title: "Bookings · Oopa" };

export default async function HostBookings({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { user } = await requireOwner("/dashboard/bookings");
  const { property: only } = await searchParams;
  const today = todayPH();
  const mine = await db.select({ id: property.id, title: property.title, type: property.type }).from(property)
    .where(manages(user.id)).orderBy(asc(property.title));
  const units = mine.filter((p) => p.type === "bnb" && (!only || p.id === only));
  const ids = mine.map((p) => p.id).filter((id) => !only || id === only);
  const rows = ids.length ? await db.query.booking.findMany({
    where: and(inArray(booking.propertyId, ids), or(isNull(booking.guestId), ne(booking.guestId, user.id))),
    orderBy: asc(booking.checkIn),
    with: { property: { columns: { title: true } } },
  }) : [];
  const all = rows.map((b) => ({ ...b, state: bookingLabel(b, today) }));
  const by = (...keys: string[]) => all.filter((b) => keys.includes(b.state.key));
  const blocks = by("blocked").filter((b) => b.checkOut > today);
  const past = by("completed", "cancelled", "declined", "expired").reverse();

  const card = (b: (typeof all)[number]) => {
    const f = b.form as GuestFormData;
    const q = b.quote as StayQuote;
    return (
      <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
        <div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.state.style}`}>{b.state.key === "requested" ? "Needs your answer" : b.state.label}</span>
          <p className="mt-1 font-semibold">{f.fullName} · {b.guests} guest{b.guests === 1 ? "" : "s"}</p>
          <p className="text-sm text-slate-600">{shortDate(b.checkIn)} to {shortDate(b.checkOut)} · {nightsLabel(q.nights)} · {formatPHP(q.totalPhp)}</p>
          <p className="text-sm text-slate-600">{b.property.title}</p>
        </div>
        <Link href={`/bookings/${b.id}`} className={`${b.state.key === "requested" ? "btn" : "btn-outline"} px-3 py-1.5 text-sm`}>{b.state.key === "requested" ? "Review request" : "View booking"}</Link>
      </li>
    );
  };
  const section = (title: string, list: typeof all, empty?: string) => (list.length || empty) ? (
    <section className="mt-8">
      <h2 className="text-xl font-semibold">{title}</h2>
      {list.length ? <ul className="mt-3 space-y-3">{list.map(card)}</ul> : <p className="mt-2 text-sm text-slate-600">{empty}</p>}
    </section>
  ) : null;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:text-emerald-700">← My listings</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Bookings</h1>
        <Link href="/dashboard/contract-template?type=bnb" className="btn-outline">Short-stay agreement</Link>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Stays at your bed and breakfast units. Trips you booked yourself are under <Link href="/bookings" className="text-emerald-700 underline">My bookings</Link>.
        {only && <> Showing one unit. <Link href="/dashboard/bookings" className="text-emerald-700 underline">Show all</Link></>}
      </p>
      {units.length === 0 && all.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center text-slate-600">
          You have no bed and breakfast units yet. Edit a unit and change its property type to <strong>Bed and breakfast</strong>, or{" "}
          <Link href="/dashboard/properties/new?type=bnb" className="text-emerald-700 underline">add a new one</Link>.
        </div>
      ) : (
        <>
          {section("Requests", by("requested"), "No requests waiting for your answer.")}
          {section("Upcoming and current stays", by("staying", "confirmed"), "No confirmed stays yet.")}
          {units.length > 0 && <div className="mt-8"><BlockDatesForm units={units} today={today} /></div>}
          {blocks.length > 0 && (
            <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 text-sm">
              {blocks.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
                  <span>{b.property.title} · nights of {shortDate(b.checkIn)}{addDays(b.checkIn, 1) === b.checkOut ? "" : ` to ${shortDate(addDays(b.checkOut, -1))}`}{b.note ? ` · ${b.note}` : ""}</span>
                  <BookingActions id={b.id} actions={["unblock"]} />
                </li>
              ))}
            </ul>
          )}
          {section("Past, cancelled and declined", past)}
        </>
      )}
    </main>
  );
}

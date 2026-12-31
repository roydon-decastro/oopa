import SceneArt from "@/components/SceneArt";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { booking, buildingPhoto, propertyPhoto } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { formatPHP } from "@/lib/format";
import { bookingLabel, nightsLabel, shortDate, todayPH, type StayQuote } from "@/lib/stay";

export const metadata = { title: "My bookings · Athom" };

export default async function MyBookings() {
  const { user } = await requireUser("/bookings");
  const today = todayPH();
  const rows = await db.query.booking.findMany({
    where: eq(booking.guestId, user.id),
    orderBy: desc(booking.checkIn),
    with: {
      property: {
        columns: { id: true, title: true, city: true, province: true },
        with: {
          photos: { orderBy: asc(propertyPhoto.position), limit: 1 },
          building: { columns: { id: true }, with: { photos: { orderBy: asc(buildingPhoto.position), limit: 1 } } },
        },
      },
    },
  });

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="page-title">My bookings</h1>
      <p className="mt-2 text-sm text-slate-600">Your bed and breakfast stays. Monthly rentals are under <Link href="/applications" className="text-emerald-700 underline">My applications</Link>.</p>
      {rows.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-lg font-medium">No bookings yet</p>
          <Link href="/listings?type=bnb" className="btn mt-6">Browse bed and breakfasts</Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {rows.map((b) => {
            const s = bookingLabel(b, today);
            const q = b.quote as StayQuote;
            const cover = b.property.photos[0] ?? b.property.building?.photos[0];
            return (
              <li key={b.id}>
                <Link href={`/bookings/${b.id}`} className="flex flex-col gap-4 card p-4 hover:border-emerald-600 sm:flex-row">
                  <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:w-36">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {cover ? <img src={cover.url} alt="" className="h-full w-full object-cover" /> : <SceneArt seed={b.property.id} type="bnb" />}
                  </div>
                  <div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.style}`}>{s.label}</span>
                    <p className="mt-1 font-semibold">{b.property.title}</p>
                    <p className="text-sm text-slate-600">{shortDate(b.checkIn)} to {shortDate(b.checkOut)} · {nightsLabel(q.nights)} · {formatPHP(q.totalPhp)}</p>
                    <p className="text-sm text-slate-600">{b.property.city}, {b.property.province}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import BookingForm from "@/components/BookingForm";
import StayPrice from "@/components/StayPrice";
import { bookableUnit, takenDates } from "@/lib/booking";
import { requireUser } from "@/lib/session";
import { clock, nightsBetween, quoteFor, shortDate, stayProblem, todayPH } from "@/lib/stay";

export const metadata = { title: "Book your stay · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function BookPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ in?: string; out?: string; guests?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const dates = { checkIn: String(sp.in ?? ""), checkOut: String(sp.out ?? "") };
  const { user } = await requireUser(`/listings/${id}/book?in=${dates.checkIn}&out=${dates.checkOut}&guests=${sp.guests ?? 1}`);
  const p = await bookableUnit(id);
  if (!p) notFound();
  if (p.ownerId === user.id) redirect(`/listings/${id}`);
  const guests = Math.min(p.terms.maxGuests, Math.max(1, Math.floor(Number(sp.guests)) || 1));
  const problem = stayProblem(dates, p.terms, await takenDates(p.id), { today: todayPH(), availableFrom: p.availableFrom });
  if (problem) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Those dates don&apos;t work</h1>
        <p className="mt-3 text-slate-600">{problem}</p>
        <Link href={`/listings/${id}`} className="btn mt-6">Choose other dates</Link>
      </main>
    );
  }
  const quote = quoteFor(nightsBetween(dates.checkIn, dates.checkOut), p.nightlyRatePhp, p.terms);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href={`/listings/${id}`} className="text-sm text-slate-500 hover:text-emerald-700">← Change dates</Link>
      <h1 className="mt-2 text-3xl font-bold">Book your stay</h1>
      <p className="mt-1 text-slate-600">{p.title} · hosted by {p.owner.name}</p>
      <section className="my-8 grid gap-6 rounded-xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-2">
        <dl className="space-y-2 text-sm">
          <div><dt className="text-slate-500">Check-in</dt><dd className="font-medium">{shortDate(dates.checkIn)}, from {clock(p.terms.checkInTime)}</dd></div>
          <div><dt className="text-slate-500">Check-out</dt><dd className="font-medium">{shortDate(dates.checkOut)}, by {clock(p.terms.checkOutTime)}</dd></div>
          <div><dt className="text-slate-500">Guests</dt><dd className="font-medium">{guests}</dd></div>
        </dl>
        <StayPrice quote={quote} />
      </section>
      <BookingForm propertyId={p.id} dates={dates} guests={guests} version={p.version} template={p.template} parties={p.parties} terms={p.terms} quote={quote}
        defaults={{ fullName: user.name, contactNumber: user.phone ?? "" }} />
    </main>
  );
}

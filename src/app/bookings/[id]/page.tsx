import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, gt, inArray, lt, ne } from "drizzle-orm";
import BookingActions from "@/components/BookingActions";
import ContractText from "@/components/ContractText";
import PrintButton from "@/components/PrintButton";
import PrintSheet from "@/components/PrintSheet";
import StayPrice from "@/components/StayPrice";
import { db } from "@/db";
import { booking } from "@/db/schema";
import { isUuid } from "@/lib/booking";
import { onOwnersSide } from "@/lib/manage";
import { requireUser } from "@/lib/session";
import { bookingLabel, nightsLabel, otherGuestNames, shortDate, todayPH, type GuestFormData, type StayQuote } from "@/lib/stay";

export const metadata = { title: "Booking · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("en-PH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Manila" });

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const { sent } = await searchParams;
  const { user } = await requireUser(`/bookings/${id}`);
  if (!isUuid(id)) notFound();
  const b = await db.query.booking.findFirst({
    where: eq(booking.id, id),
    with: {
      guest: { columns: { email: true } },
      property: { columns: { id: true, title: true }, with: { owner: { columns: { name: true, phone: true, email: true } } } },
    },
  });
  // Only the guest, the host and the unit's managers can see a booking.
  const isHost = !!b && await onOwnersSide(user.id, { propertyId: b.propertyId, renterId: b.guestId });
  if (!b || b.status === "blocked" || (b.guestId !== user.id && !isHost)) notFound();
  const f = b.form as GuestFormData;
  const q = b.quote as StayQuote;
  const today = todayPH();
  const s = bookingLabel(b, today);
  const { owner } = b.property;
  const clash = isHost && s.key === "requested" ? await db.query.booking.findFirst({
    where: and(eq(booking.propertyId, b.propertyId), ne(booking.id, b.id), inArray(booking.status, ["confirmed", "blocked"]),
      lt(booking.checkIn, b.checkOut), gt(booking.checkOut, b.checkIn)),
    columns: { id: true },
  }) : null;

  const actions = isHost
    ? s.key === "requested" ? (clash ? ["decline" as const] : ["confirm" as const, "decline" as const]) : s.key === "confirmed" || s.key === "staying" ? ["cancel" as const] : []
    : s.key === "requested" || s.key === "confirmed" || (s.key === "staying" && b.checkIn === today) ? ["cancel" as const] : [];

  const NOTE: Record<string, string> = isHost ? {
    requested: clash ? "These dates have since been booked or blocked, so you can't confirm this request." : "Check the guest's details and the agreement. Confirming signs the agreement as the host and closes these dates.",
    confirmed: `Collect ${q.downPaymentPhp ? "the down payment now, and the balance" : "the payment"}${q.depositPhp ? " and deposit" : ""} by check-in. Check the guest's ID when they arrive.`,
    staying: "Your guest is staying now.",
    completed: q.depositPhp ? "The stay is over. Return the deposit, less any deductions." : "The stay is over.",
    expired: "The check-in date passed before this was confirmed.",
  } : {
    requested: "The host hasn't answered yet. We'll email you when they do. Don't pay anything until the booking is confirmed.",
    confirmed: `Your dates are held. Arrange the ${q.downPaymentPhp ? "down payment" : "payment"} with ${owner.name}, and bring your valid ID to check-in.`,
    staying: "Enjoy your stay.",
    completed: "This stay is over.",
    declined: "The host couldn't take this booking. You don't owe anything.",
    expired: "The host didn't confirm before the check-in date. You don't owe anything.",
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 print:max-w-none print:p-0">
      <div className="print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={isHost ? "/dashboard/bookings" : "/bookings"} className="text-sm text-slate-500 hover:text-emerald-700">← {isHost ? "Bookings" : "My bookings"}</Link>
          <PrintButton />
        </div>
        {sent && s.key === "requested" && !isHost && <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Booking request sent to {owner.name}.</p>}
        <span className={`mt-6 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${s.style}`}>{isHost && s.key === "requested" ? "Needs your answer" : s.label}</span>
        <h1 className="mt-1 text-3xl font-bold"><Link href={`/listings/${b.property.id}`} className="hover:text-emerald-700">{b.property.title}</Link></h1>
        <p className="mt-1 text-slate-600">{shortDate(b.checkIn)} to {shortDate(b.checkOut)} · {nightsLabel(q.nights)} · {b.guests} guest{b.guests === 1 ? "" : "s"}</p>
        {NOTE[s.key] && <p className="mt-3 text-sm text-slate-700">{NOTE[s.key]}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!isHost && (s.key === "confirmed" || s.key === "staying") && (
            <Link href={`/issues/new?property=${b.property.id}`} className="btn-outline px-3 py-1.5 text-sm">🛠 Report an issue</Link>
          )}
          <BookingActions id={b.id} actions={actions} />
        </div>

        <div className="my-8 grid gap-6 rounded-xl border border-slate-200 p-5 sm:grid-cols-2">
          <div>
            <h2 className="font-semibold">{isHost ? "Guest" : "Host"}</h2>
            {isHost ? (
              <dl className="mt-2 space-y-1 text-sm text-slate-700">
                <div>{f.fullName}</div>
                <div>{f.contactNumber} · {b.guest?.email}</div>
                <div>{f.address}</div>
                <div>{f.idType} {f.idNumber}</div>
                {otherGuestNames(f).length > 0 && <div>With {otherGuestNames(f).join(", ")}</div>}
                {f.arrival && <div>Arriving: {f.arrival}</div>}
                {f.message && <div className="whitespace-pre-line rounded-md bg-slate-50 p-2">{f.message}</div>}
              </dl>
            ) : <p className="mt-2 text-sm text-slate-700">{owner.name}<br />{owner.phone || owner.email}</p>}
          </div>
          <div><h2 className="mb-2 font-semibold">Price</h2><StayPrice quote={q} /></div>
        </div>
      </div>

      <PrintSheet>
        <ContractText body={b.agreement ?? ""} />
        <section className="mt-8 break-inside-avoid border-t border-slate-300 pt-4 font-serif text-[15px] text-slate-900">
          <h2 className="font-bold">SIGNATURE RECORD</h2>
          <div className="mt-3 grid grid-cols-2 gap-6">
            <div>
              <p className="text-lg italic">{b.signedName}</p>
              <p className="border-t border-slate-400 pt-1 text-sm">GUEST · signed {when(b.createdAt)}</p>
            </div>
            <div>
              <p className="text-lg italic">{b.hostSignedName ?? "\u00a0"}</p>
              <p className="border-t border-slate-400 pt-1 text-sm">HOST · {b.confirmedAt ? `signed ${when(b.confirmedAt)}` : "not signed"}</p>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-600">
            Booking reference: {b.id}.{b.status === "cancelled" ? " This booking was cancelled." : !b.confirmedAt ? " This agreement is not in effect because the host has not confirmed the booking." : ""}
          </p>
        </section>
      </PrintSheet>
    </main>
  );
}

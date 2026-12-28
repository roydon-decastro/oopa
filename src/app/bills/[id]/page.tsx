import Link from "next/link";
import { notFound } from "next/navigation";
import BillActions from "@/components/BillActions";
import BillSheet from "@/components/BillSheet";
import BillStatusBadge from "@/components/BillStatusBadge";
import PrintButton from "@/components/PrintButton";
import PrintSheet from "@/components/PrintSheet";
import { billSheet, monthLabel } from "@/lib/bill";
import { billFor } from "@/lib/bill-access";
import { requireUser } from "@/lib/session";
import { formatPHP2 } from "@/lib/utilities";

export const metadata = { title: "Utility bill · Oopa" };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireUser(`/bills/${id}`);
  const found = await billFor(id, user.id);
  if (!found) notFound();
  const { bill: b, unit, isOwner, accountName } = found;
  const date = (d: Date) => d.toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });
  const carried = b.carriedTo ? unit.bills.find((x) => x.id === b.carriedTo) : null;
  const mine = b.paidById === user.id;
  const payer = b.paidById == null ? null : mine ? "You" : isOwner ? b.tenants.find((t) => t.renterId === b.paidById)?.renterName ?? "The renter" : "Someone in your room";
  const paidBefore = b.settles.length - 1;

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 print:max-w-none print:p-0">
      <div className="mb-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={isOwner ? `/dashboard/properties/${unit.id}/utilities` : "/bills"} className="text-sm text-slate-500 hover:text-emerald-700">← {isOwner ? "Utility bills" : "My bills"}</Link>
          <div className="flex flex-wrap gap-2">
            <a href={`/bills/${b.id}/pdf`} className="btn-outline">Download PDF</a>
            <PrintButton label="Print" />
          </div>
        </div>
        <section aria-label="Payment" className="mt-6 rounded-xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xl font-bold">{formatPHP2(b.totalPhp)}</p>
            <BillStatusBadge status={b.status} isOwner={isOwner} />
          </div>
          <div className="mt-2 space-y-1 text-sm text-slate-600 empty:hidden">
            {b.previousBalancePhp > 0 && <p>Includes {formatPHP2(b.previousBalancePhp)} from {paidBefore} earlier unpaid bill{paidBefore === 1 ? "" : "s"}. Paying this total settles {paidBefore === 1 ? "it" : "them"} too.</p>}
            {carried && <p>{b.paidAt ? "Paid together with" : "This amount is also in the previous balance of"} the <Link className="text-emerald-700 underline" href={`/bills/${carried.id}`}>{monthLabel(carried.readingDate)} bill</Link>.</p>}
            {b.notReceivedAt && !b.paidAt && <p className="text-red-700">{isOwner ? "You said" : "The owner said"} the payment hadn&apos;t arrived ({date(b.notReceivedAt)}).</p>}
            {b.paidAt && payer && <p>{payer} marked this as paid on {date(b.paidAt)}.{b.paidNote && (isOwner || mine) ? ` ${b.paidNote}` : ""}</p>}
            {b.confirmedAt && <p>{isOwner ? "You" : "The owner"} {payer ? "confirmed the payment" : "recorded this as paid"} on {date(b.confirmedAt)}.</p>}
            {unit.perBed && <p>This is one bill for the whole room, shared by everyone staying in it.</p>}
            {isOwner && b.tenants.length === 0 && <p>No renter on Oopa is matched to this bill, so only you can see it.</p>}
          </div>
          <div className="mt-4 empty:hidden"><BillActions key={b.status} id={b.id} status={b.status} totalPhp={b.totalPhp} isOwner={isOwner} mine={mine} /></div>
        </section>
      </div>
      <PrintSheet>
        <div className="rounded-xl border border-slate-200 p-5 sm:p-8 print:border-0 print:p-0"><BillSheet sheet={billSheet(b, unit, accountName)} /></div>
      </PrintSheet>
    </main>
  );
}

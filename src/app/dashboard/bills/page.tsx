import Link from "next/link";
import BillActions from "@/components/BillActions";
import BillStatusBadge from "@/components/BillStatusBadge";
import { billSettingsOf, monthLabel } from "@/lib/bill";
import { ownerUnits } from "@/lib/bill-access";
import { requireOwner } from "@/lib/session";
import { shortDate } from "@/lib/stay";
import { formatPHP2, UTILITY_LABEL } from "@/lib/utilities";

export const metadata = { title: "Utility bills · Oopa" };

export default async function OwnerBills() {
  const { user } = await requireOwner("/dashboard/bills");
  const units = await ownerUnits(user.id);
  // One row per payment: bills carried into a newer one are settled with it.
  const all = units.flatMap((unit) => unit.bills.filter((b) => !b.carriedTo && !b.tenants.some((t) => t.renterId === user.id)).map((b) => ({ b, unit })))
    .sort((x, y) => y.b.readingDate.localeCompare(x.b.readingDate));
  const marked = all.filter(({ b }) => b.status === "marked");
  const unpaid = all.filter(({ b }) => b.status === "unpaid" || b.status === "overdue");
  const paid = all.filter(({ b }) => b.status === "paid").slice(0, 20);
  const own = units.find((u) => u.ownerId === user.id);
  const noAccounts = !!own && billSettingsOf(own.owner.billSettings).accounts.length === 0;

  const list = (rows: typeof all, empty: string) => rows.length === 0 ? <p className="mt-3 text-sm text-slate-600">{empty}</p> : (
    <ul className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
      {rows.map(({ b, unit }) => (
        <li key={b.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <Link href={`/bills/${b.id}`} className="font-semibold hover:text-emerald-700">{unit.title}</Link>
              <BillStatusBadge status={b.status} isOwner />
            </p>
            <p className="text-slate-600">
              {b.tenants.map((t) => t.renterName).join(", ") || "No renter on Oopa"} · {UTILITY_LABEL[b.utility]}, {monthLabel(b.readingDate)}
              {b.status !== "paid" && b.dueDate && ` · due ${shortDate(b.dueDate)}`}
            </p>
            {b.status === "marked" && b.paidNote && <p className="text-slate-600">How they paid: {b.paidNote}</p>}
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="font-bold">{formatPHP2(b.totalPhp)}</p>
            {b.status !== "paid" && <div className="mt-2"><BillActions id={b.id} status={b.status} totalPhp={b.totalPhp} isOwner mine={false} /></div>}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:text-emerald-700">← My listings</Link>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Utility bills</h1>
        <Link href="/dashboard/bills/settings" className="btn-outline">Bill settings</Link>
      </div>
      <p className="mt-1 text-slate-600">A bill is made each time you save a meter reading, and the renter sees it right away.</p>
      {units.some((u) => u.ownerId !== user.id) && (
        <p className="mt-1 text-sm text-slate-600">For places you manage for someone else, the owner&apos;s bill settings are used. Only they can change where renters pay.</p>
      )}
      {noAccounts && (
        <p className="mt-6 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your bills don&apos;t say where to pay yet. <Link href="/dashboard/bills/settings" className="font-medium underline">Add your GCash or bank accounts</Link>
        </p>
      )}
      <section aria-label="Payments to confirm" className="mt-8"><h2 className="text-xl font-semibold">Payments to confirm</h2>{list(marked, "None right now. When a renter marks a bill as paid, it shows here.")}</section>
      <section aria-label="Unpaid" className="mt-10"><h2 className="text-xl font-semibold">Unpaid</h2>{list(unpaid, "No unpaid bills.")}</section>
      {paid.length > 0 && <section aria-label="Paid" className="mt-10"><h2 className="text-xl font-semibold">Recently paid</h2>{list(paid, "")}</section>}
    </main>
  );
}

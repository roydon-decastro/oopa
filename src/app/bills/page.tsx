import Link from "next/link";
import BillStatusBadge from "@/components/BillStatusBadge";
import { monthLabel, type Bill } from "@/lib/bill";
import { renterUnits } from "@/lib/bill-access";
import { requireUser } from "@/lib/session";
import { shortDate } from "@/lib/stay";
import { describeTerms, effectiveTerms, formatPHP2, formatRate, UNIT, UTILITY_LABEL, type Utility } from "@/lib/utilities";

export const metadata = { title: "My bills · Oopa" };

const ICON: Record<Utility, string> = { electricity: "⚡", water: "💧" };
const isOpen = (b: Bill) => b.status === "unpaid" || b.status === "overdue";

export default async function MyBills() {
  const { user } = await requireUser("/bills");
  const units = await renterUnits(user.id);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">My bills</h1>
      <p className="mt-1 text-slate-600">Electricity and water bills from your unit&apos;s own meters.</p>
      {units.length === 0 && (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-lg font-medium">No bills yet</p>
          <p className="mt-2 text-sm text-slate-600">Once an owner approves your lease application, your meter readings and utility bills appear here.</p>
        </div>
      )}
      {units.map((u) => {
        // The newest unpaid bill already includes the older ones, except in a shared room, where each stands alone.
        const toPay = u.bills.filter((b) => isOpen(b) && !b.carriedTo);
        return (
          <section key={u.id} aria-label={u.title} className="mt-10">
            <h2 className="text-xl font-semibold">{u.title}</h2>
            {u.movedOut && <p className="text-sm text-slate-600">You moved out on {shortDate(u.movedOut)}.</p>}

            {toPay.length > 0 ? (
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                {toPay.map((b) => (
                  <li key={b.id} className={`rounded-xl border p-5 ${b.status === "overdue" ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
                    <p className="text-sm font-medium">{ICON[b.utility]} {UTILITY_LABEL[b.utility]} · {monthLabel(b.readingDate)}</p>
                    <p className="mt-1 text-2xl font-bold">{formatPHP2(b.totalPhp)}</p>
                    <p className="text-sm text-slate-700">
                      {b.dueDate ? `${b.status === "overdue" ? "Was due" : "Due"} ${shortDate(b.dueDate)}` : "To pay"}
                      {b.previousBalancePhp > 0 && ` · includes ${formatPHP2(b.previousBalancePhp)} from before`}
                    </p>
                    <Link href={`/bills/${b.id}`} className="btn mt-4 px-3 py-1.5 text-sm">View bill</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-4 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Nothing to pay right now.</p>}

            {(["electricity", "water"] as Utility[]).map((utility) => {
              const history = u.readings.filter((r) => r.utility === utility);
              const terms = describeTerms(effectiveTerms(u, u.building, utility), utility);
              if (!history.length && !terms) return null;
              return (
                <div key={utility} className="mt-8">
                  <h3 className="font-semibold">{ICON[utility]} {UTILITY_LABEL[utility]}</h3>
                  {terms && <p className="text-sm text-slate-600">{terms}</p>}
                  {history.length > 0 && (
                    <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr><th className="p-3">Reading date</th><th className="p-3">Meter reading</th><th className="p-3">Used</th><th className="p-3">Rate</th><th className="p-3 text-right">Bill</th><th className="p-3">Status</th><th className="p-3"></th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {history.map((r) => {
                            const b = u.bills.find((x) => x.id === r.id);
                            return (
                              <tr key={r.id}>
                                <td className="whitespace-nowrap p-3">{shortDate(r.readingDate)}</td>
                                <td className="p-3">{r.reading.toLocaleString("en-PH")}</td>
                                <td className="p-3">{r.consumption != null ? `${r.consumption.toLocaleString("en-PH")} ${UNIT[utility]}` : <span className="text-xs text-slate-500">Starting reading</span>}</td>
                                <td className="p-3">{r.ratePhp != null ? formatRate(r.ratePhp) : "—"}</td>
                                <td className="p-3 text-right font-medium">{b ? formatPHP2(b.chargesPhp) : "—"}</td>
                                <td className="p-3">
                                  {b && <BillStatusBadge status={b.status} />}
                                  {b && isOpen(b) && b.carriedTo && <span className="mt-1 block text-xs text-slate-500">Added to your newest bill</span>}
                                </td>
                                <td className="whitespace-nowrap p-3 text-right">
                                  {b && <><Link className="text-emerald-700 underline" href={`/bills/${b.id}`}>View</Link>{" · "}<a className="text-emerald-700 underline" href={`/bills/${b.id}/pdf`}>PDF</a></>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </main>
  );
}

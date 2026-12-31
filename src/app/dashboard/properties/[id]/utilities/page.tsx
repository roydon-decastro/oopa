import Link from "next/link";
import { notFound } from "next/navigation";
import BillStatusBadge from "@/components/BillStatusBadge";
import { ownerUnits } from "@/lib/bill-access";
import { requireOwner } from "@/lib/session";
import MeterEntry from "@/components/MeterEntry";
import DeleteReadingButton from "@/components/DeleteReadingButton";
import { saveReadings } from "@/app/dashboard/utilities/actions";
import { meterRows, validDate } from "@/lib/meter-rows";
import { describeTerms, effectiveTerms, formatPHP2, formatRate, UNIT, UTILITY_LABEL, type Utility } from "@/lib/utilities";
import UtilityIcon from "@/components/UtilityIcon";

export const metadata = { title: "Utility bills · Athom" };

export default async function PropertyUtilities({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }>;
}) {
  const { id } = await params;
  const date = validDate((await searchParams).date);
  const { user } = await requireOwner(`/dashboard/properties/${id}/utilities`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [p] = await ownerUnits(user.id, id);
  if (!p) notFound();
  const name = p.building ? `${p.building.name} · Unit ${p.unitLabel}` : p.title;
  const months = [...new Set(p.readings.filter((r) => r.amountPhp != null).map((r) => r.readingDate.slice(0, 7)))];

  const sections = await Promise.all((["electricity", "water"] as Utility[]).map(async (u) => ({
    utility: u,
    terms: effectiveTerms(p, p.building, u),
    rows: await meterRows([p], u, date),
    history: p.readings.filter((r) => r.utility === u),
  })));

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <Link href={p.building ? `/dashboard/buildings/${p.building.id}` : "/dashboard"} className="text-sm text-slate-500 hover:text-emerald-700">
        ← {p.building ? p.building.name : "My listings"}
      </Link>
      <h1 className="mt-2 page-title">Utility bills</h1>
      <p className="text-slate-600">{name}</p>
      <p className="mt-2 text-sm text-slate-600">
        The renter sees each bill as soon as you save its reading. <Link className="text-emerald-700 underline" href="/dashboard/bills">All bills</Link>{" · "}
        <Link className="text-emerald-700 underline" href="/dashboard/bills/settings">Bill settings</Link>
      </p>

      {months.length > 0 && (
        <div className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm">
          <strong>Monthly statements, electricity and water together:</strong>{" "}
          {months.map((m, i) => (
            <span key={m}>{i > 0 && " · "}
              <Link className="text-emerald-800 underline" href={`/dashboard/properties/${p.id}/utilities/statement?month=${m}`}>
                {new Date(m + "-01").toLocaleDateString("en-PH", { month: "long", year: "numeric" })}
              </Link>
            </span>
          ))}
        </div>
      )}

      {sections.map(({ utility, terms, rows, history }) => (
        <section key={utility} className="mt-10">
          <h2 className="section-title"><UtilityIcon utility={utility} /> {UTILITY_LABEL[utility]}</h2>
          <p className="text-sm text-slate-600">
            {describeTerms(terms, utility) ?? "Not set"} ·{" "}
            <Link className="text-emerald-700 underline" href={`/dashboard/properties/${p.id}/edit`}>change</Link>
          </p>
          {terms.billing === "submeter" && (
            <>
              <div className="mt-4"><MeterEntry utility={utility} date={date} rows={rows} action={saveReadings.bind(null, [p.id])} /></div>
              {history.length > 0 && (
                <div className="mt-6 overflow-x-auto card">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr><th className="p-3">Date</th><th className="p-3">Reading</th><th className="p-3">Used</th><th className="p-3">Rate</th><th className="p-3 text-right">Bill</th><th className="p-3">Status</th><th className="p-3"></th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {history.map((r, i) => {
                        const b = p.bills.find((x) => x.id === r.id);
                        return (
                        <tr key={r.id}>
                          <td className="p-3">{r.readingDate}</td>
                          <td className="p-3">{r.reading.toLocaleString("en-PH")}</td>
                          <td className="p-3">{r.consumption != null ? `${r.consumption.toLocaleString("en-PH")} ${UNIT[utility]}` : <span className="text-xs text-slate-500">Starting reading</span>}</td>
                          <td className="p-3">{r.ratePhp != null ? formatRate(r.ratePhp) : "—"}</td>
                          <td className="p-3 text-right font-medium">{b ? <Link className="text-emerald-700 underline" href={`/bills/${b.id}`}>{formatPHP2(b.chargesPhp)}</Link> : "—"}</td>
                          <td className="p-3">{b && <BillStatusBadge status={b.status} isOwner />}</td>
                          <td className="p-3 text-right">{i === 0 && !r.paidAt && <DeleteReadingButton id={r.id} />}</td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      ))}
    </main>
  );
}

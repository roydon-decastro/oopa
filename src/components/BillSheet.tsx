import type { BillSheetData } from "@/lib/bill";

/** The bill as it's printed. src/lib/bill-pdf.tsx draws the same thing for the PDF; keep the two alike. */
export default function BillSheet({ sheet: s }: { sheet: BillSheetData }) {
  const facts = (rows: string[][]) => (
    <dl className="grid grid-cols-[10rem_1fr] gap-y-0.5 px-1">
      {rows.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd>: {v}</dd></div>)}
    </dl>
  );
  const heading = "mb-3 mt-5 border-t-2 border-dotted border-slate-500 pt-2 font-bold";
  return (
    <article className="text-sm text-black">
      <h1 className="mb-5 border-b-2 border-black pb-2 text-xl font-bold">{s.title}</h1>
      {facts(s.about)}
      <h2 className={heading}>Metering Information</h2>
      {facts(s.metering)}
      <h2 className={heading}>Billing Summary</h2>
      <dl className="grid grid-cols-[1fr_8rem] gap-y-0.5 px-1 sm:grid-cols-[1fr_10rem]">
        {s.summary.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd className="text-slate-600">{v}</dd></div>)}
      </dl>
      <div className="mt-5 grid grid-cols-[1fr_auto] gap-y-1 border-y-2 border-dotted border-slate-500 px-1 py-2 sm:grid-cols-[1fr_10rem]">
        <p className="text-lg font-bold text-red-600">TOTAL AMOUNT DUE</p>
        <p className="whitespace-nowrap text-lg font-bold text-red-600">{s.total}</p>
        {s.due && <><p>Payment due date</p><p className="text-slate-600">{s.due}</p></>}
        {s.paid && <><p>Status</p><p className="font-bold text-emerald-700">{s.paid}</p></>}
      </div>
      {s.accounts.length > 0 && (
        <>
          <h2 className="mb-3 mt-2 font-bold">You may pay at the following accounts:</h2>
          <table className="w-full text-left">
            <tbody>{s.accounts.map((a, i) => <tr key={i}><td className="px-1 py-0.5">{a.bank}</td><td className="py-0.5">{a.number}</td><td className="py-0.5">{a.name}</td></tr>)}</tbody>
          </table>
        </>
      )}
      <div className="mt-5 border-t-2 border-dotted border-slate-500 pt-3 text-xs text-slate-600">
        {s.warning && <p className="text-red-600">{s.warning}</p>}
        {s.notes.map((n, i) => <p key={i} className="break-words">{n}</p>)}
      </div>
      <p className="mt-8 text-center font-bold text-sky-600">{s.tagline}</p>
    </article>
  );
}

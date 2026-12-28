import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ChecklistAnswer from "@/components/ChecklistAnswer";
import PrintButton from "@/components/PrintButton";
import PrintSheet from "@/components/PrintSheet";
import { CONDITIONS, KIND_LABEL, METER_KEY, byRoom, checklistPath, isWorse, itemsOf, kindOf, settle, settlementOf, type Condition } from "@/lib/inspection";
import { tenancyFor } from "@/lib/inspection-access";
import { issueTime } from "@/lib/issue";
import { requireUser } from "@/lib/session";
import { shortDate } from "@/lib/stay";
import { UNIT, UTILITY_LABEL, formatPHP2 } from "@/lib/utilities";

export const metadata = { title: "Checklist · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const Badge = ({ c }: { c: Condition | "" }) => c ? <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${CONDITIONS[c].style}`}>{CONDITIONS[c].label}</span> : <span className="text-slate-400">–</span>;

function Photos({ urls, label }: { urls: string[]; label: string }) {
  return urls.length > 0 && (
    <div className="mt-2 flex flex-wrap gap-2">
      {urls.map((url, n) => (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${label}, photo ${n + 1}`} className="size-20 rounded-md object-cover" />
        </a>
      ))}
    </div>
  );
}

export default async function ChecklistPage({ params, searchParams }: {
  params: Promise<{ id: string; kind: string }>; searchParams: Promise<{ saved?: string; reading?: string; unit?: string }>;
}) {
  const { id, kind: slug } = await params;
  const { saved, reading, unit } = await searchParams;
  const { user } = await requireUser(`/applications/${id}/checklist/${slug}`);
  // Only this renter and the unit's owner, and the renter only once it's sent.
  const kind = kindOf(slug);
  const t = kind && await tenancyFor(id, user.id);
  if (!t) notFound();
  const row = t[kind];
  if (!row?.sentAt || !row.inspectedOn) {
    if (t.isOwner && t.status === "approved") redirect(`${checklistPath(id, kind)}/edit`);
    notFound();
  }
  const sentAt = row.sentAt;
  const items = itemsOf(row);
  // Photos the owner added after sending show up once they save.
  const photosOf = (key: string) => row.photos.filter((x) => x.itemKey === key && x.createdAt <= sentAt).map((x) => x.url);
  const moveIn = kind === "move_out" && t.move_in?.sentAt ? t.move_in : null;
  const before = new Map(itemsOf(moveIn).map((i) => [i.key, i]));
  const bad = items.filter((i) => (moveIn ? isWorse(before.get(i.key)?.condition, i.condition) : i.condition === "broken" || i.condition === "missing"));
  const meters = (["electricity", "water"] as const).map((u) => {
    const now = u === "electricity" ? row.electricityReading : row.waterReading;
    const then = moveIn && (u === "electricity" ? moveIn.electricityReading : moveIn.waterReading);
    return { u, now, then, used: now != null && then != null && now >= then ? Math.round((now - then) * 100) / 100 : null, photos: photosOf(METER_KEY[u]) };
  });
  const money = settle(items, kind === "move_out" ? settlementOf(row) : null);
  const other = t.isOwner ? t.renter : t.property.owner;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={kind === "move_out" && t.moveOut ? `/applications/${id}/move-out` : t.isOwner ? "/dashboard/applications" : "/applications"} className="text-sm text-slate-500 hover:text-emerald-700">
          ← {kind === "move_out" && t.moveOut ? "Move-out" : t.isOwner ? "Applications" : "My applications"}
        </Link>
        <div className="flex flex-wrap gap-2">
          {t.isOwner && t.status === "approved" && <Link href={`${checklistPath(id, kind)}/edit`} className="btn-outline">Edit checklist</Link>}
          <PrintButton />
        </div>
      </div>
      {t.isOwner && saved && <p className="mb-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800 print:hidden">{saved === "updated" ? "Changes saved." : "Sent."} We emailed {t.renter.name} to check and confirm it.{unit === "occupied" && " The unit is now marked occupied."}</p>}
      {t.isOwner && reading && <p className="mb-6 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">Utility bills already has a later meter reading, so the reading here is only kept on this checklist.</p>}

      <div className="mb-8 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm print:hidden">
        {row.confirmedAt ? (
          <p className="text-emerald-800">✓ {t.isOwner ? `${t.renter.name} confirmed` : "You confirmed"} this checklist on {issueTime(row.confirmedAt)}.</p>
        ) : t.isOwner ? (
          <p>{row.renterNote ? `${t.renter.name} says something is different. Edit the checklist to correct it, or call them.` : `Waiting for ${t.renter.name} to confirm it.`}</p>
        ) : (
          <p>{row.renterNote ? `You told ${other.name} that something is different. You can still change your comment, or confirm the checklist.` : `Compare this with the unit. If it's right, confirm it. If not, tell ${other.name} what's different.`}</p>
        )}
        {row.renterNote && (t.isOwner || row.confirmedAt) && <p className="mt-2 whitespace-pre-line break-words"><strong>{t.isOwner ? t.renter.name : "You"}:</strong> {row.renterNote}</p>}
        {!t.isOwner && !row.confirmedAt && <ChecklistAnswer key={sentAt.getTime()} applicationId={id} kind={kind} version={sentAt.getTime()} said={row.renterNote ?? ""} />}
      </div>

      <PrintSheet>
        <h1 className="text-3xl font-bold print:text-2xl">{KIND_LABEL[kind]}</h1>
        <p className="mt-1 font-medium">{t.property.title}</p>
        <p className="text-sm text-slate-600">{[t.property.street, t.property.barangay, t.property.city, t.property.province].filter(Boolean).join(", ")}</p>
        <p className="mt-1 text-sm text-slate-600">Owner: {t.property.owner.name} · Renter: {t.renter.name} · Checked on {shortDate(row.inspectedOn)}</p>
        <p className="mt-4 font-medium">
          {bad.length === 0
            ? moveIn ? "Nothing got worse since move-in." : `Nothing is broken or missing. ${items.length} items checked.`
            : `${bad.length} of ${items.length} items ${moveIn ? (bad.length === 1 ? "is worse than at move-in" : "are worse than at move-in") : (bad.length === 1 ? "is broken or missing" : "are broken or missing")}: ${bad.map((i) => `${i.name} (${i.room})`).join(", ")}.`}
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {meters.map((m) => (
            <div key={m.u} className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm text-slate-600">{m.u === "electricity" ? "⚡" : "💧"} {UTILITY_LABEL[m.u]} reading</p>
              <p className="text-2xl font-bold">{m.now != null ? `${m.now.toLocaleString("en-PH")} ${UNIT[m.u]}` : "Not recorded"}</p>
              {m.then != null && <p className="text-sm text-slate-600">At move-in: {m.then.toLocaleString("en-PH")} {UNIT[m.u]}{m.used != null && ` · used ${m.used.toLocaleString("en-PH")} ${UNIT[m.u]}`}</p>}
              <Photos urls={m.photos} label={`${UTILITY_LABEL[m.u]} meter`} />
            </div>
          ))}
        </div>

        {byRoom(items).map(([room, list]) => (
          <section key={room} className="mt-6">
            <h2 className="break-after-avoid text-lg font-semibold">{room}</h2>
            <table className="mt-2 w-full table-fixed border-collapse text-left text-sm">
              <thead><tr className="border-b border-slate-300 text-slate-600">
                <th className="py-2 pr-2 font-medium">Item</th>
                {moveIn && <th className="w-20 py-2 pr-2 font-medium sm:w-28">Move-in</th>}
                <th className="w-20 py-2 pr-2 font-medium sm:w-28">{moveIn ? "Now" : "Condition"}</th>
                <th className="w-2/5 py-2 font-medium">Notes</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-200">
                {list.map((i) => {
                  const was = before.get(i.key);
                  return (
                    <tr key={i.key} className={`break-inside-avoid align-top ${isWorse(was?.condition, i.condition) ? "bg-red-50" : ""}`}>
                      <td className="break-words py-2 pr-2">{i.name}</td>
                      {moveIn && <td className="py-2 pr-2"><Badge c={was?.condition ?? ""} /></td>}
                      <td className="py-2 pr-2"><Badge c={i.condition} /></td>
                      <td className="break-words py-2">
                        {i.note}
                        {i.costPhp ? <p className="font-medium">Repair cost: {formatPHP2(i.costPhp)}</p> : null}
                        {was?.note && <p className="text-xs text-slate-500">At move-in: {was.note}</p>}
                        <Photos urls={photosOf(i.key)} label={`${i.name}, ${room}`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))}
        {(money.depositPhp != null || money.lines.length > 0) && (
          <section className="mt-8 break-inside-avoid rounded-xl border border-slate-200 p-4">
            <h2 className="text-lg font-semibold">{money.depositPhp != null ? "Deposit" : "Repairs and charges"}</h2>
            <dl className="mt-2 space-y-1 text-sm">
              {money.depositPhp != null && <div className="flex justify-between gap-3"><dt>Deposit held</dt><dd>{formatPHP2(money.depositPhp)}</dd></div>}
              {money.lines.map((l, n) => <div key={n} className="flex justify-between gap-3"><dt className="min-w-0 break-words">{l.label}</dt><dd className="shrink-0">−{formatPHP2(l.amountPhp)}</dd></div>)}
              <div className="flex justify-between gap-3 border-t border-slate-200 pt-1"><dt>Total deductions</dt><dd>{formatPHP2(money.totalPhp)}</dd></div>
              {money.depositPhp != null && <div className="flex justify-between gap-3 text-base font-bold"><dt>To return to {t.renter.name}</dt><dd>{formatPHP2(money.returnPhp)}</dd></div>}
              {money.depositPhp != null && money.owedPhp > 0 && <div className="flex justify-between gap-3 font-medium text-red-700"><dt>Still owed by {t.renter.name}</dt><dd>{formatPHP2(money.owedPhp)}</dd></div>}
            </dl>
          </section>
        )}
        {row.notes && <section className="mt-6"><h2 className="text-lg font-semibold">Other notes</h2><p className="mt-1 whitespace-pre-line break-words text-sm">{row.notes}</p></section>}
        {row.renterNote && <section className="mt-6 hidden print:block"><h2 className="text-lg font-semibold">Renter&apos;s comment</h2><p className="mt-1 whitespace-pre-line break-words text-sm">{row.renterNote}</p></section>}
        {moveIn && <p className="mt-6 text-sm print:hidden"><Link className="text-emerald-700 underline" href={checklistPath(id, "move_in")}>See the move-in checklist and its photos</Link></p>}

        <div className="mt-16 hidden break-inside-avoid grid-cols-2 gap-12 text-sm print:grid">
          {[["Owner", t.property.owner.name], ["Renter", t.renter.name]].map(([role, name]) => (
            <div key={role} className="border-t border-slate-900 pt-1"><p className="font-medium">{name}</p><p>{role} · Signature and date</p></div>
          ))}
        </div>
      </PrintSheet>
    </main>
  );
}

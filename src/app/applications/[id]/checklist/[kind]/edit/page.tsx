import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import ChecklistForm, { type MeterInfo } from "@/components/ChecklistForm";
import { db } from "@/db";
import { leaseApplication, leaseContract, meterReading, user as userTable } from "@/db/schema";
import { billSettingsOf } from "@/lib/bill";
import { ContractFields } from "@/lib/contract";
import type { LeaseTerms } from "@/lib/lease";
import { KIND_LABEL, checklistPath, defaultItems, itemsOf, kindOf, settlementOf } from "@/lib/inspection";
import { tenancyFor } from "@/lib/inspection-access";
import { isMetered } from "@/lib/readings";
import { requireUser } from "@/lib/session";
import { shortDate, todayPH } from "@/lib/stay";
import { UNIT, effectiveTerms, type Utility } from "@/lib/utilities";

export const metadata = { title: "Fill in a checklist · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditChecklist({ params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind: slug } = await params;
  const { user } = await requireUser(`/applications/${id}/checklist/${slug}/edit`);
  const kind = kindOf(slug);
  const t = kind && await tenancyFor(id, user.id);
  if (!t) notFound();
  if (!t.isOwner) redirect(checklistPath(id, kind));
  if (t.status !== "approved") redirect("/dashboard/applications");
  const row = t[kind];
  const moveIn = kind === "move_out" && t.move_in?.sentAt ? t.move_in : null;
  const before = itemsOf(moveIn);
  const saved = itemsOf(row);
  // A move-out starts from the same list that was checked at move-in.
  const items = saved.length ? saved : before.length ? before.map((i) => ({ ...i, condition: "" as const, note: "", costPhp: null })) : defaultItems(t.property);

  const last = await db.query.meterReading.findMany({ where: eq(meterReading.propertyId, t.property.id), orderBy: desc(meterReading.readingDate) });
  const owner = await db.query.user.findFirst({ where: eq(userTable.id, t.property.ownerId), columns: { billSettings: true } });
  const settings = billSettingsOf(owner?.billSettings);
  const meter = (u: Utility): MeterInfo => {
    const metered = isMetered(t.property, u);
    const own = u === "electricity" ? row?.electricityMeterReadingId : row?.waterMeterReadingId;
    const prev = last.find((r) => r.utility === u && r.id !== own);
    const first = moveIn && (u === "electricity" ? moveIn.electricityReading : moveIn.waterReading);
    const terms = effectiveTerms(t.property, t.property.building, u);
    return {
      bill: metered && prev ? { from: prev.reading, ratePhp: terms.ratePhp, minimumPhp: terms.minimumPhp, extras: settings[u] } : null,
      metered, meterNo: u === "electricity" ? t.property.electricMeterNo : t.property.waterMeterNo,
      reading: (u === "electricity" ? row?.electricityReading : row?.waterReading) ?? null,
      hint: [
        first != null && `At move-in: ${first.toLocaleString("en-PH")} ${UNIT[u]}`,
        metered && prev && `Last reading: ${prev.reading.toLocaleString("en-PH")} on ${shortDate(prev.readingDate)}`,
        metered && (kind === "move_in" ? "Sending also saves it in Utility bills as this renter's starting reading" : "Sending also saves it in Utility bills as the final reading, with its charge"),
      ].filter(Boolean).join(" · ") || null,
    };
  };

  // The deposit from the contract, else from the terms the renter applied under. The owner can change it.
  const agreedDeposit = async () => {
    const [contract, lease] = await Promise.all([
      db.query.leaseContract.findFirst({ where: eq(leaseContract.applicationId, id), columns: { fields: true } }),
      db.query.leaseApplication.findFirst({ where: eq(leaseApplication.applicationId, id), columns: { terms: true } }),
    ]);
    const f = ContractFields.safeParse(contract?.fields).data;
    const fromContract = f ? Number(f.rentPhp.replace(/,/g, "")) * Number(f.depositMonths) : 0;
    const terms = lease?.terms as LeaseTerms | undefined;
    return fromContract > 0 ? fromContract : terms ? terms.rentPhp * terms.depositMonths || null : null;
  };
  const settlement = kind === "move_in" ? null : settlementOf(row) ?? { depositPhp: await agreedDeposit(), deductions: [] };

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <Link href={row?.sentAt ? checklistPath(id, kind) : kind === "move_out" ? `/applications/${id}/move-out` : "/dashboard/applications"} className="text-sm text-slate-500 hover:text-emerald-700">
        ← {row?.sentAt ? "Checklist" : kind === "move_out" ? "Move-out" : "Applications"}
      </Link>
      <h1 className="mt-2 text-3xl font-bold">{KIND_LABEL[kind]}</h1>
      <p className="mt-1 text-slate-600">{t.renter.name} · {t.property.title}</p>
      <p className="mt-3 text-sm text-slate-600">
        {kind === "move_in"
          ? "Walk through the unit with the renter and mark what works and what doesn't. Photos help if there's a question about the deposit later." + (row?.sentAt || t.property.bedsTotal != null || t.property.status === "rented" ? "" : " Sending it also marks the unit occupied.")
          : moveIn ? "Walk through the unit with the renter. Each item shows how it was at move-in, so you can see what changed."
          : "Walk through the unit with the renter. There's no move-in checklist to compare with."}
      </p>
      {row?.renterNote && !row.confirmedAt && (
        <p className="mt-4 whitespace-pre-line rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>{t.renter.name} says:</strong> {row.renterNote}</p>
      )}
      <ChecklistForm applicationId={id} kind={kind} sent={!!row?.sentAt} renter={t.renter.name} today={todayPH()}
        inspectedOn={row?.inspectedOn ?? todayPH()} notes={row?.notes ?? ""} items={items} settlement={settlement}
        photos={(row?.photos ?? []).map((x) => ({ id: x.id, itemKey: x.itemKey, url: x.url }))}
        meters={{ electricity: meter("electricity"), water: meter("water") }}
        before={Object.fromEntries(before.map((i) => [i.key, { condition: i.condition, note: i.note }]))} />
    </main>
  );
}

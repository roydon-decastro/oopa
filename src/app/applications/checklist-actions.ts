"use server";

import { and, eq, inArray, isNull, ne, or, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db";
import { inspection, inspectionPhoto, meterReading, property } from "@/db/schema";
import { isUuid } from "@/lib/booking";
import { sendEmail } from "@/lib/email";
import {
  InspectionInput, KIND_LABEL, MAX_ITEMS, METER_KEY, checklistPath, isChargeable, isWorse, itemsOf, notReady, settle,
  type InspectionInputData, type InspectionKind,
} from "@/lib/inspection";
import { tenancyFor, type Tenancy } from "@/lib/inspection-access";
import { isMetered, nextReading } from "@/lib/readings";
import { teamEmails } from "@/lib/manage";
import { requireOwner, requireUser } from "@/lib/session";
import { shortDate, todayPH } from "@/lib/stay";
import { deletePhoto, uploadPhoto, validatePhoto } from "@/lib/storage";
import { UTILITY_LABEL, formatPHP2, type Utility } from "@/lib/utilities";

type Result = { error?: string; saved?: boolean } | undefined;
const isKind = (k: string): k is InspectionKind => k === "move_in" || k === "move_out";

function revalidate(t: Tenancy, kind: InspectionKind) {
  for (const p of [checklistPath(t.id, kind), `/applications/${t.id}/move-out`, "/applications", "/dashboard/applications", "/dashboard"]) revalidatePath(p);
}

async function ownersTenancy(applicationId: string, userId: string): Promise<{ t: Tenancy } | { error: string }> {
  const t = await tenancyFor(applicationId, userId);
  if (!t?.isOwner) return { error: "Application not found." };
  if (t.status !== "approved") return { error: "Approve the lease application before filling in a checklist." };
  return { t };
}

/**
 * Uploads one photo as soon as the owner takes it, so a long checklist isn't sent in one big request.
 * On a checklist that was already sent, the renter sees new photos once the owner saves.
 */
export async function addChecklistPhoto(applicationId: string, kind: InspectionKind, itemKey: string, formData: FormData): Promise<{ error: string } | { photo: { id: string; itemKey: string; url: string } }> {
  const { user } = await requireOwner();
  const found = await ownersTenancy(applicationId, user.id);
  if ("error" in found) return found;
  const file = formData.get("photo");
  if (!isKind(kind) || !/^[a-z0-9-]{1,60}$/.test(itemKey) || !(file instanceof File) || !file.size) return { error: "Choose a photo." };
  const problem = validatePhoto(file);
  if (problem) return { error: problem };
  if ((found.t[kind]?.photos.length ?? 0) >= MAX_ITEMS * 2) return { error: "This checklist has too many photos. Remove some first." };

  await db.insert(inspection).values({ applicationId, kind }).onConflictDoNothing();
  const row = await db.query.inspection.findFirst({ where: and(eq(inspection.applicationId, applicationId), eq(inspection.kind, kind)), columns: { id: true } });
  if (!row) return { error: "Couldn't save the photo. Try again." };
  const url = await uploadPhoto(file, `checklists/${row.id}`);
  const [photo] = await db.insert(inspectionPhoto).values({ inspectionId: row.id, itemKey, url, createdAt: new Date() })
    .returning({ id: inspectionPhoto.id, itemKey: inspectionPhoto.itemKey, url: inspectionPhoto.url });
  return { photo };
}

type MeterPlan = { utility: Utility; linkedId: string | null; keep: boolean; remove: boolean; insert: typeof meterReading.$inferInsert | null; skipped: boolean };

/** Works out what a sent checklist's reading changes in Utility bills, without changing anything yet. */
async function planReading(t: Tenancy, kind: InspectionKind, utility: Utility, d: InspectionInputData): Promise<MeterPlan | { error: string }> {
  const row = t[kind];
  const linkedId = (utility === "electricity" ? row?.electricityMeterReadingId : row?.waterMeterReadingId) ?? null;
  const reading = d[utility];
  const plan: MeterPlan = { utility, linkedId, keep: false, remove: false, insert: null, skipped: false };
  const linked = linkedId ? await db.query.meterReading.findFirst({ where: eq(meterReading.id, linkedId) }) : undefined;
  if (linked && linked.reading === reading && linked.readingDate === d.inspectedOn) return { ...plan, keep: true };
  const metered = isMetered(t.property, utility);
  if (!linked && (!metered || reading == null)) return plan;

  if (linked) {
    // Later bills count from this reading, so it can't change under them.
    const after = await nextReading(t.property, utility, linked.readingDate, linked.reading, { ignoreId: linked.id });
    if (after.later) return { error: `The ${utility} reading and date can't change: there's a later reading (${after.later}) in Utility bills that was charged from it. Delete that one first.` };
    if (linked.paidAt) return { error: `The ${utility} reading and date can't change: its bill is already marked as paid. Undo the payment on the bill first.` };
    plan.remove = true;
    if (!metered || reading == null) return plan;
  }
  const same = await db.query.meterReading.findFirst({
    where: and(eq(meterReading.propertyId, t.property.id), eq(meterReading.utility, utility), eq(meterReading.readingDate, d.inspectedOn)),
  });
  if (same && same.id !== linked?.id) {
    if (same.reading === reading) return plan;
    return { error: `${UTILITY_LABEL[utility]}: Utility bills already has a reading of ${same.reading} for ${shortDate(d.inspectedOn)}. Use the same number, or delete that reading first.` };
  }
  const next = await nextReading(t.property, utility, d.inspectedOn, reading!, { starting: kind === "move_in", ignoreId: linked?.id });
  if (next.later) return { ...plan, skipped: true };
  if (!next.values) return { error: `${UTILITY_LABEL[utility]}: ${next.error}` };
  return { ...plan, insert: next.values };
}

async function applyReading(plan: MeterPlan): Promise<string | null> {
  if (plan.keep) return plan.linkedId;
  if (plan.remove && plan.linkedId) await db.delete(meterReading).where(eq(meterReading.id, plan.linkedId));
  if (!plan.insert) return null;
  const [row] = await db.insert(meterReading).values(plan.insert).returning({ id: meterReading.id });
  return row.id;
}

/** Saves the owner's checklist as a draft, or sends it. Saving one that was already sent sends the changes and asks the renter to confirm again. */
export async function saveChecklist(applicationId: string, kind: InspectionKind, input: InspectionInputData, removedPhotoIds: string[], send: boolean): Promise<Result> {
  const { user } = await requireOwner();
  const found = await ownersTenancy(applicationId, user.id);
  if ("error" in found) return found;
  if (!isKind(kind)) return { error: "Checklist not found." };
  const { t } = found;
  const row = t[kind];
  const parsed = InspectionInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.inspectedOn > todayPH()) return { error: "The date of the check can't be in the future." };
  if (kind === "move_out" && t.move_in?.sentAt && t.move_in.inspectedOn && d.inspectedOn < t.move_in.inspectedOn) {
    return { error: `The move-out check can't be before the move-in check (${shortDate(t.move_in.inspectedOn)}).` };
  }

  const before = new Map(itemsOf(t.move_in?.sentAt ? t.move_in : null).map((i) => [i.key, i.condition]));
  // Costs left on items that are fine now, or were already like that at move-in, don't count.
  d.items = d.items.map((i) => ({ ...i, costPhp: kind === "move_out" && isChargeable(before.get(i.key), i.condition) ? i.costPhp : null }));
  if (kind === "move_in") d.settlement = null;

  const wasSent = !!row?.sentAt;
  const sending = send || wasSent;
  let meters = { electricityMeterReadingId: row?.electricityMeterReadingId ?? null, waterMeterReadingId: row?.waterMeterReadingId ?? null };
  let skipped = false;
  if (sending) {
    const problem = notReady(d, { electricity: isMetered(t.property, "electricity"), water: isMetered(t.property, "water") });
    if (problem) return { error: problem };
    const electricity = await planReading(t, kind, "electricity", d);
    if ("error" in electricity) return electricity;
    const water = await planReading(t, kind, "water", d);
    if ("error" in water) return water;
    meters = { electricityMeterReadingId: await applyReading(electricity), waterMeterReadingId: await applyReading(water) };
    skipped = electricity.skipped || water.skipped;
  }

  const values = {
    inspectedOn: d.inspectedOn, items: d.items, settlement: d.settlement, notes: d.notes, electricityReading: d.electricity, waterReading: d.water, ...meters,
    sentAt: sending ? new Date() : null, confirmedAt: null, renterNote: null,
  };
  const [saved] = await db.insert(inspection).values({ applicationId, kind, ...values })
    .onConflictDoUpdate({ target: [inspection.applicationId, inspection.kind], set: { ...values, updatedAt: new Date() } }).returning({ id: inspection.id });

  // Photos the owner removed, and photos of items that are no longer on the list.
  const keys = [...d.items.map((i) => i.key), ...Object.values(METER_KEY)];
  const removed = removedPhotoIds.filter(isUuid);
  const gone = await db.delete(inspectionPhoto).where(and(
    eq(inspectionPhoto.inspectionId, saved.id),
    or(notInArray(inspectionPhoto.itemKey, keys), removed.length ? inArray(inspectionPhoto.id, removed) : undefined),
  )).returning({ url: inspectionPhoto.url });
  await Promise.all(gone.map((p) => deletePhoto(p.url)));

  revalidate(t, kind);
  revalidatePath(`/dashboard/properties/${t.property.id}/utilities`);
  if (t.property.buildingId) revalidatePath(`/dashboard/buildings/${t.property.buildingId}/meters`);
  if (!sending) return { saved: true };

  // The renter is moving in, so a whole unit is now occupied and off the site. Per-bed rooms count the bed at approval.
  // Not when they've already moved out again and the owner is only completing the records.
  let occupied = false;
  if (kind === "move_in" && !wasSent && !t.move_out?.sentAt) {
    const done = await db.update(property).set({ status: "rented", vacantFrom: null }).where(and(
      eq(property.id, t.property.id), isNull(property.bedsTotal), ne(property.type, "bnb"), ne(property.status, "rented"),
    )).returning({ id: property.id });
    occupied = done.length > 0;
    if (occupied) {
      revalidatePath("/listings");
      revalidatePath(`/listings/${t.property.id}`);
      if (t.property.buildingId) for (const p of ["/dashboard/buildings", "/buildings"]) revalidatePath(`${p}/${t.property.buildingId}`);
    }
  }

  const what = KIND_LABEL[kind].toLowerCase();
  const money = settle(d.items, d.settlement);
  const flagged = d.items.filter((i) => (kind === "move_out" ? isWorse(before.get(i.key) ?? "good", i.condition) : i.condition !== "good"));
  after(() => sendEmail({
    to: t.renter.email,
    subject: `${wasSent ? "Updated" : "Please check"}: ${what} for ${t.property.title}`,
    heading: wasSent ? `${t.property.owner.name} updated your ${what}` : `Your ${what} is ready`,
    lines: [
      `${d.items.length} items checked on ${shortDate(d.inspectedOn)}. ${flagged.length ? `${flagged.length} ${kind === "move_out" ? "in worse condition than at move-in" : "not in good condition"}.` : kind === "move_out" ? "Nothing got worse since you moved in." : "Everything is in good condition."}`,
      ...(money.depositPhp != null ? [`${formatPHP2(money.returnPhp)} of the ${formatPHP2(money.depositPhp)} deposit is to be returned, after ${formatPHP2(money.totalPhp)} in deductions.${money.owedPhp ? ` ${formatPHP2(money.owedPhp)} is still owed.` : ""}`]
        : money.totalPhp ? [`Repairs and other charges: ${formatPHP2(money.totalPhp)}.`] : []),
      "Go through it, then confirm it or say what's different. It's your record of the unit's condition if there's a question about your deposit.",
    ],
    cta: { label: "Open the checklist", path: checklistPath(applicationId, kind) },
  }));
  redirect(`${checklistPath(applicationId, kind)}?saved=${wasSent ? "updated" : "sent"}${skipped ? "&reading=skipped" : ""}${occupied ? "&unit=occupied" : ""}`);
}

/** The renter confirms a checklist, or says what's different. `version` is the sentAt they were looking at. */
export async function answerChecklist(applicationId: string, kind: InspectionKind, version: number, agree: boolean, note: string): Promise<Result> {
  const { user } = await requireUser(`/applications/${applicationId}`);
  const t = await tenancyFor(applicationId, user.id);
  const row = t && isKind(kind) ? t[kind] : null;
  if (!t || t.renterId !== user.id || !row?.sentAt) return { error: "Checklist not found." };
  const text = String(note).trim();
  if (text.length > 2000) return { error: "Keep your comment under 2,000 characters." };
  if (!agree && !text) return { error: "Write what's different, so the owner can correct it." };
  const stale = { error: "The owner just changed this checklist. Reload the page and read it again." };
  if (row.sentAt.getTime() !== version) return stale;
  const done = await db.update(inspection).set({ confirmedAt: agree ? new Date() : null, renterNote: text || null })
    .where(and(eq(inspection.id, row.id), eq(inspection.sentAt, row.sentAt), isNull(inspection.confirmedAt))).returning({ id: inspection.id });
  if (!done.length) return stale;
  revalidate(t, kind);
  const what = KIND_LABEL[kind].toLowerCase();
  after(async () => sendEmail({
    to: await teamEmails(t.property.id, user.id),
    subject: `${agree ? "Confirmed" : "Comment on"}: ${what} for ${t.property.title}`,
    heading: agree ? `${t.renter.name} confirmed the ${what}` : `${t.renter.name} says something on the ${what} is different`,
    lines: [...(text ? [text] : []), ...(agree ? [] : ["Edit the checklist to correct it. They'll be asked to confirm it again."])],
    cta: { label: "Open the checklist", path: checklistPath(applicationId, kind) },
  }));
}

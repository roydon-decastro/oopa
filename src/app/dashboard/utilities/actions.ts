"use server";

import { and, eq, inArray, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { meterReading, property, user as userTable } from "@/db/schema";
import { canManage, manages } from "@/lib/manage";
import { requireOwner } from "@/lib/session";
import { nextReading } from "@/lib/readings";
import { billFor } from "@/lib/bill-access";
import { monthLabel } from "@/lib/bill";
import { sendEmail } from "@/lib/email";
import { shortDate } from "@/lib/stay";
import { formatPHP2, UTILITY_LABEL } from "@/lib/utilities";

export type ReadingsState = { error?: string; saved?: number } | undefined;

const Input = z.object({
  utility: z.enum(["electricity", "water"]),
  readingDate: z.string().date("Choose the reading date."),
});

/**
 * Saves one reading per unit for a date. Usage = this reading − the unit's previous reading;
 * charge = usage × the unit's current rate (with the water minimum, if any). Blank rows are skipped.
 */
export async function saveReadings(propertyIds: string[], _prev: ReadingsState, formData: FormData): Promise<ReadingsState> {
  const { user } = await requireOwner();
  const parsed = Input.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { utility, readingDate } = parsed.data;
  if (readingDate > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) return { error: "The reading date can't be in the future." };

  const units = await db.query.property.findMany({
    where: and(inArray(property.id, propertyIds), manages(user.id)),
    with: { building: true },
  });

  let saved = 0;
  for (const u of units) {
    const raw = String(formData.get(`reading_${u.id}`) ?? "").trim();
    if (raw === "") continue;
    const reading = Number(raw);
    const label = u.unitLabel ? `Unit ${u.unitLabel}` : u.title;
    if (!Number.isFinite(reading) || reading < 0) return { error: `${label}: enter a valid meter reading.` };

    const existing = await db.query.meterReading.findFirst({
      where: and(eq(meterReading.propertyId, u.id), eq(meterReading.utility, utility), eq(meterReading.readingDate, readingDate)),
    });
    if (existing?.paidAt) {
      if (existing.reading === reading) { saved++; continue; }
      return { error: `${label}: this bill is already marked as paid. Undo the payment on the bill before changing its reading.` };
    }
    const next = await nextReading(u, utility, readingDate, reading);
    if (next.later) return { error: `${label}: there's already a later reading (${next.later}). Delete it first to enter an older one.` };
    if (!next.values) return { error: `${label}: ${next.error}` };
    const { values } = next;
    const [row] = await db.insert(meterReading).values(values)
      .onConflictDoUpdate({ target: [meterReading.propertyId, meterReading.utility, meterReading.readingDate], set: values }).returning({ id: meterReading.id });
    saved++;
    if (values.amountPhp != null && existing?.amountPhp !== values.amountPhp) after(() => emailBill(row.id, user.id, existing?.amountPhp != null));
    revalidatePath(`/dashboard/properties/${u.id}/utilities`);
    if (u.buildingId) revalidatePath(`/dashboard/buildings/${u.buildingId}/meters`);
  }
  if (saved === 0) return { error: "Enter at least one reading." };
  return { saved };
}

/** Tells the renters a bill belongs to that it's ready, or that its amount changed. */
async function emailBill(id: string, userId: string, updated: boolean) {
  const found = await billFor(id, userId);
  if (!found?.bill.tenants.length) return;
  const { bill, unit } = found;
  const what = `${monthLabel(bill.readingDate)} ${UTILITY_LABEL[bill.utility].toLowerCase()} bill`;
  const renters = await db.select({ email: userTable.email }).from(userTable).where(inArray(userTable.id, bill.tenants.map((t) => t.renterId)));
  await Promise.all(renters.map(({ email }) => sendEmail({
    to: email,
    subject: `${updated ? "Updated: " : ""}${what} for ${unit.title}`,
    heading: updated ? `Your ${what} was updated` : `Your ${what} is ready`,
    lines: [`${formatPHP2(bill.totalPhp)}${bill.dueDate ? `, due ${shortDate(bill.dueDate)}` : ""}.`, "Open it to see the meter readings, download it, or mark it as paid."],
    cta: { label: "Open the bill", path: `/bills/${id}` },
  })));
}

/** Only a unit's latest reading can be deleted, so earlier usage figures stay consistent. */
export async function deleteReading(id: string) {
  const { user } = await requireOwner();
  const r = await db.query.meterReading.findFirst({ where: eq(meterReading.id, id), with: { property: true } });
  if (!r || !(await canManage(user.id, r.propertyId))) throw new Error("Reading not found.");
  const newer = await db.query.meterReading.findFirst({
    where: and(eq(meterReading.propertyId, r.propertyId), eq(meterReading.utility, r.utility), gt(meterReading.readingDate, r.readingDate)),
  });
  if (newer) throw new Error("Only the latest reading can be deleted.");
  if (r.paidAt) throw new Error("This bill is marked as paid. Undo the payment first.");
  await db.delete(meterReading).where(eq(meterReading.id, id));
  revalidatePath(`/dashboard/properties/${r.propertyId}/utilities`);
  if (r.property.buildingId) revalidatePath(`/dashboard/buildings/${r.property.buildingId}/meters`);
}

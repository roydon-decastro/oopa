"use server";

import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/db";
import { meterReading, user as userTable } from "@/db/schema";
import { billFor } from "@/lib/bill-access";
import { monthLabel, parseBillSettings, type Bill } from "@/lib/bill";
import { sendEmail } from "@/lib/email";
import { teamEmails } from "@/lib/manage";
import { requireOwner, requireUser } from "@/lib/session";
import { formatPHP2, UTILITY_LABEL } from "@/lib/utilities";

type Result = { error: string } | undefined;
type Found = NonNullable<Awaited<ReturnType<typeof billFor>>>;

const NOT_FOUND = { error: "Bill not found." };
const CHANGED = { error: "This bill just changed. Reload the page and check it again." };
const billName = (b: Bill) => `${monthLabel(b.readingDate)} ${UTILITY_LABEL[b.utility].toLowerCase()} bill`;

function revalidate({ bill, unit }: Found) {
  for (const p of ["/bills", `/bills/${bill.id}`, "/dashboard", "/dashboard/bills", `/dashboard/properties/${unit.id}/utilities`]) revalidatePath(p);
}

/** The bills settled by the same payment as this one. */
const samePayment = (b: Bill) => and(eq(meterReading.propertyId, b.propertyId), eq(meterReading.utility, b.utility), eq(meterReading.paidAt, b.paidAt!));

/** Marks a bill, with the earlier unpaid ones in its balance, as paid. `seen` is the total on the page they pressed the button on. */
async function settle(b: Bill, seen: number, values: Partial<typeof meterReading.$inferInsert>): Promise<Result> {
  if (b.paidAt || b.totalPhp !== seen) return CHANGED;
  const done = await db.update(meterReading).set({ ...values, notReceivedAt: null })
    .where(and(inArray(meterReading.id, b.settles), isNull(meterReading.paidAt))).returning({ id: meterReading.id });
  return done.length ? undefined : CHANGED;
}

/** The renter says they paid. The owner still has to confirm it. */
export async function markBillPaid(id: string, seen: number, note: string): Promise<Result> {
  const { user } = await requireUser(`/bills/${id}`);
  const found = await billFor(id, user.id);
  if (!found || found.isOwner) return NOT_FOUND;
  const text = String(note).trim();
  if (text.length > 200) return { error: "Keep the payment details under 200 characters." };
  const { bill, unit } = found;
  const problem = await settle(bill, seen, { paidAt: new Date(), paidById: user.id, paidNote: text || null });
  if (problem) return problem;
  revalidate(found);
  after(async () => sendEmail({
    to: await teamEmails(unit.id, user.id),
    subject: `Payment to confirm: ${billName(bill)} for ${unit.title}`,
    heading: `${user.name} marked a bill as paid`,
    lines: [`${formatPHP2(bill.totalPhp)} for the ${billName(bill)}, ${unit.title}.`, ...(text ? [`How they paid: ${text}`] : []), "Check that you received it, then confirm the payment."],
    cta: { label: "Open the bill", path: `/bills/${id}` },
  }));
}

/** The renter takes back their mark, as long as the owner hasn't confirmed it. */
export async function unmarkBillPaid(id: string): Promise<Result> {
  const { user } = await requireUser(`/bills/${id}`);
  const found = await billFor(id, user.id);
  if (!found?.bill.paidAt || found.isOwner || found.bill.paidById !== user.id) return NOT_FOUND;
  const done = await db.update(meterReading).set({ paidAt: null, paidById: null, paidNote: null })
    .where(and(samePayment(found.bill), isNull(meterReading.confirmedAt))).returning({ id: meterReading.id });
  if (!done.length) return { error: "The owner already confirmed this payment." };
  revalidate(found);
}

/** The owner confirms the renter's payment, or records one the renter didn't mark, such as cash. */
export async function confirmBillPaid(id: string, seen: number): Promise<Result> {
  const { user } = await requireOwner(`/bills/${id}`);
  const found = await billFor(id, user.id);
  if (!found?.isOwner) return NOT_FOUND;
  const { bill, unit } = found;
  if (bill.status === "paid") return CHANGED;
  const now = new Date();
  if (bill.paidAt) {
    const done = await db.update(meterReading).set({ confirmedAt: now }).where(and(samePayment(bill), isNull(meterReading.confirmedAt))).returning({ id: meterReading.id });
    if (!done.length) return CHANGED;
  } else {
    const problem = await settle(bill, seen, { paidAt: now, confirmedAt: now, paidById: null, paidNote: null });
    if (problem) return problem;
  }
  revalidate(found);
  notifyTenants(found, {
    subject: `Payment confirmed: ${billName(bill)}`,
    heading: "Your payment is confirmed",
    lines: [`${unit.owner.name} confirmed the payment for your ${billName(bill)}, ${unit.title}.`],
  });
}

/** The owner didn't get the payment, or confirmed by mistake: the bill goes back to unpaid. */
export async function reopenBill(id: string): Promise<Result> {
  const { user } = await requireOwner(`/bills/${id}`);
  const found = await billFor(id, user.id);
  if (!found?.isOwner || !found.bill.paidAt) return NOT_FOUND;
  const { bill, unit } = found;
  const byRenter = !!bill.paidById;
  const done = await db.update(meterReading)
    .set({ paidAt: null, paidById: null, paidNote: null, confirmedAt: null, notReceivedAt: byRenter ? new Date() : null })
    .where(and(samePayment(bill), bill.confirmedAt ? isNotNull(meterReading.confirmedAt) : isNull(meterReading.confirmedAt))).returning({ id: meterReading.id });
  if (!done.length) return CHANGED;
  revalidate(found);
  if (byRenter) notifyTenants(found, {
    subject: `Payment not received: ${billName(bill)}`,
    heading: "The owner hasn't received your payment",
    lines: [`${unit.owner.name} says the payment for your ${billName(bill)}, ${unit.title}, hasn't arrived. Check it with them, then mark the bill as paid again.`],
  });
}

function notifyTenants({ bill }: Found, mail: { subject: string; heading: string; lines: string[] }) {
  after(async () => {
    const to = await db.select({ email: userTable.email }).from(userTable).where(inArray(userTable.id, bill.tenants.map((t) => t.renterId)));
    await Promise.all(to.map(({ email }) => sendEmail({ ...mail, to: email, cta: { label: "Open the bill", path: `/bills/${bill.id}` } })));
  });
}

export type BillSettingsState = { error?: string; saved?: boolean } | undefined;

export async function saveBillSettings(_prev: BillSettingsState, formData: FormData): Promise<BillSettingsState> {
  const { user } = await requireOwner("/dashboard/bills/settings");
  const parsed = parseBillSettings(formData);
  if ("error" in parsed) return parsed;
  await db.update(userTable).set({ billSettings: parsed.data }).where(eq(userTable.id, user.id));
  revalidatePath("/dashboard/bills/settings");
  return { saved: true };
}

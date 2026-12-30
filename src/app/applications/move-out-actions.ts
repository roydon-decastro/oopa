"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db";
import { moveOut } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { MoveOutInput, ProposeInput, inspectionSlotProblem, moveOutDateProblem, slotLabel, waitingFor } from "@/lib/inspection";
import { tenancyFor, type Tenancy } from "@/lib/inspection-access";
import { teamEmails } from "@/lib/manage";
import { requireUser } from "@/lib/session";
import { shortDate } from "@/lib/stay";

export type MoveOutState = { error?: string } | undefined;

const pathOf = (id: string) => `/applications/${id}/move-out`;

function revalidate(id: string) {
  for (const p of [pathOf(id), "/applications", "/dashboard/applications", "/dashboard"]) revalidatePath(p);
}

/** Emails the other side about the move-out. */
function tell(t: Tenancy, mail: { subject: string; heading: string; lines: string[] }) {
  after(async () => sendEmail({
    ...mail, subject: `${mail.subject}: ${t.property.title}`, to: t.isOwner ? t.renter.email : await teamEmails(t.property.id, t.renterId),
    cta: { label: "View the move-out", path: pathOf(t.id) },
  }));
}

const DONE = "The move-out inspection is already done.";
const STALE = "The other side just changed this. Reload the page to see the latest.";

/** A move-out that's still going on, for either side. */
async function openMoveOut(id: string, userId: string) {
  const t = await tenancyFor(id, userId);
  if (!t?.moveOut || t.moveOut.cancelledAt) return { error: "There's no move-out request here." };
  if (t.move_out?.sentAt) return { error: DONE };
  return { t, m: t.moveOut };
}

/** The renter tells the owner they're leaving and picks a time for the inspection, or changes what they sent. */
export async function requestMoveOut(applicationId: string, _prev: MoveOutState, formData: FormData): Promise<MoveOutState> {
  const { user } = await requireUser(pathOf(applicationId));
  const t = await tenancyFor(applicationId, user.id);
  if (!t || t.renterId !== user.id) return { error: "Application not found." };
  if (t.status !== "approved") return { error: "You can only do this for a place you're renting." };
  if (t.move_out?.sentAt) return { error: DONE };
  const parsed = MoveOutInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const old = t.moveOut && !t.moveOut.cancelledAt ? t.moveOut : null;
  const sameSlot = old?.inspectionDate === d.inspectionDate && old.inspectionTime === d.inspectionTime;
  const problem = (old?.moveOutDate === d.moveOutDate ? null : moveOutDateProblem(d.moveOutDate))
    ?? (sameSlot && old.agreedAt ? null : inspectionSlotProblem(d.inspectionDate, d.inspectionTime, d.moveOutDate));
  if (problem) return { error: problem };

  // Keeping the owner's proposed time is the same as agreeing to it.
  const agreedAt = sameSlot ? old.agreedAt ?? (old.proposedByOwner ? new Date() : null) : null;
  const values = { ...d, proposedByOwner: sameSlot && old.proposedByOwner, ownerNote: sameSlot ? old.ownerNote : "", agreedAt, cancelledAt: null };
  await db.insert(moveOut).values({ applicationId, ...values })
    .onConflictDoUpdate({ target: moveOut.applicationId, set: { ...values, updatedAt: new Date(), ...(old ? {} : { createdAt: new Date() }) } });
  revalidate(applicationId);
  tell(t, {
    subject: old ? "Move-out changed" : "Moving out",
    heading: old ? `${t.renter.name} changed their move-out` : `${t.renter.name} is moving out on ${shortDate(d.moveOutDate)}`,
    lines: [
      `Move-out date: ${shortDate(d.moveOutDate)}.`,
      agreedAt ? `The inspection is set for ${slotLabel(d)}.` : `They'd like the inspection on ${slotLabel(d)}. Agree to it, or propose another time.`,
      ...(d.reason ? [`Their message: ${d.reason}`] : []),
    ],
  });
  redirect(`${pathOf(applicationId)}?saved=${old ? "changed" : "sent"}`);
}

/** The owner proposes another time for the inspection. */
export async function proposeInspection(applicationId: string, _prev: MoveOutState, formData: FormData): Promise<MoveOutState> {
  const { user } = await requireUser(pathOf(applicationId));
  const open = await openMoveOut(applicationId, user.id);
  if (!open.t) return { error: open.error };
  const { t, m } = open;
  if (!t.isOwner) return { error: "Application not found." };
  const parsed = ProposeInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.inspectionDate === m.inspectionDate && d.inspectionTime === m.inspectionTime) {
    return { error: m.agreedAt ? "That's the time you already agreed on." : m.proposedByOwner ? "You already proposed this time." : "That's the time they asked for. Click Agree instead." };
  }
  const problem = inspectionSlotProblem(d.inspectionDate, d.inspectionTime, m.moveOutDate);
  if (problem) return { error: problem };
  const done = await db.update(moveOut).set({ ...d, proposedByOwner: true, agreedAt: null }).where(and(eq(moveOut.id, m.id), isNull(moveOut.cancelledAt))).returning({ id: moveOut.id });
  if (!done.length) return { error: STALE };
  revalidate(applicationId);
  tell(t, {
    subject: "New inspection time",
    heading: `${t.property.owner.name} proposed another time for your move-out inspection`,
    lines: [`Proposed: ${slotLabel(d)}.`, ...(d.ownerNote ? [d.ownerNote] : []), "Agree to it, or pick another time."],
  });
  redirect(`${pathOf(applicationId)}?saved=proposed`);
}

/** Whoever didn't propose the time agrees to it. The time is passed in, so nobody agrees to one they haven't seen. */
export async function agreeInspection(applicationId: string, date: string, time: string): Promise<MoveOutState> {
  const { user } = await requireUser(pathOf(applicationId));
  const open = await openMoveOut(applicationId, user.id);
  if (!open.t) return { error: open.error };
  const { t, m } = open;
  if (waitingFor(m) !== (t.isOwner ? "owner" : "renter") || m.inspectionDate !== date || m.inspectionTime !== time) return { error: STALE };
  if (inspectionSlotProblem(date, time, m.moveOutDate)) return { error: "That time has already passed. Pick another one." };
  const done = await db.update(moveOut).set({ agreedAt: new Date() }).where(and(
    eq(moveOut.id, m.id), eq(moveOut.inspectionDate, date), eq(moveOut.inspectionTime, time),
    eq(moveOut.proposedByOwner, m.proposedByOwner), isNull(moveOut.agreedAt), isNull(moveOut.cancelledAt),
  )).returning({ id: moveOut.id });
  if (!done.length) return { error: STALE };
  revalidate(applicationId);
  tell(t, {
    subject: "Inspection confirmed",
    heading: `The move-out inspection is set for ${slotLabel(m)}`,
    lines: [`${user.name} agreed to the time.`, `Move-out date: ${shortDate(m.moveOutDate)}.`],
  });
}

/** The renter is staying after all. */
export async function cancelMoveOut(applicationId: string): Promise<MoveOutState> {
  const { user } = await requireUser(pathOf(applicationId));
  const open = await openMoveOut(applicationId, user.id);
  if (!open.t) return { error: open.error };
  const { t, m } = open;
  if (t.renterId !== user.id) return { error: "Application not found." };
  await db.update(moveOut).set({ cancelledAt: new Date(), agreedAt: null }).where(eq(moveOut.id, m.id));
  revalidate(applicationId);
  tell(t, {
    subject: "Move-out cancelled",
    heading: `${t.renter.name} cancelled their move-out`,
    lines: [`They no longer plan to leave on ${shortDate(m.moveOutDate)}. If you already posted the unit with that date, take the date off.`],
  });
}

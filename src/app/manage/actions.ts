"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { building, property, propertyManager, user as userTable } from "@/db/schema";
import { auth } from "@/lib/auth";
import { isUuid } from "@/lib/booking";
import { sendEmail } from "@/lib/email";
import { INVITE_DAYS, inviteFor, managersPath, type ManagedPlace } from "@/lib/manage-invite";
import { requireOwner, requireUser } from "@/lib/session";

export type ManagerState = { error?: string; invited?: string } | undefined;

const MAX_MANAGERS = 20;
const Email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(200));

/** The place, if this user is its owner. Managers can't add or remove other managers. */
async function ownPlace({ kind, id }: ManagedPlace, userId: string): Promise<{ name: string } | null> {
  if (!isUuid(id)) return null;
  if (kind === "building") {
    return await db.query.building.findFirst({ where: and(eq(building.id, id), eq(building.ownerId, userId)), columns: { name: true } }) ?? null;
  }
  // A unit in a building is managed with its building.
  const p = await db.query.property.findFirst({ where: and(eq(property.id, id), eq(property.ownerId, userId), isNull(property.buildingId)), columns: { title: true } });
  return p ? { name: p.title } : null;
}

/** Invites someone by email. Inviting an address again replaces its link with a new one. */
export async function inviteManager(place: ManagedPlace, _prev: ManagerState, formData: FormData): Promise<ManagerState> {
  const { user } = await requireOwner();
  const found = await ownPlace(place, user.id);
  if (!found) return { error: "Only the owner can add managers." };
  const parsed = Email.safeParse(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data;
  if (email === user.email.toLowerCase()) return { error: "That's your own address. You already manage this as the owner." };
  const column = place.kind === "building" ? propertyManager.buildingId : propertyManager.propertyId;
  const current = await db.select({ email: propertyManager.email }).from(propertyManager).where(eq(column, place.id));
  if (current.length >= MAX_MANAGERS && !current.some((m) => m.email === email)) return { error: `You can have up to ${MAX_MANAGERS} managers. Remove one first.` };

  const token = randomBytes(24).toString("base64url");
  const done = await db.insert(propertyManager)
    .values({ email, token, ...(place.kind === "building" ? { buildingId: place.id } : { propertyId: place.id }) })
    // Someone who already accepted keeps their access, and doesn't get another link.
    .onConflictDoUpdate({ target: [column, propertyManager.email], set: { token, invitedAt: new Date() }, setWhere: isNull(propertyManager.userId) })
    .returning({ id: propertyManager.id });
  if (!done.length) return { error: `${email} already manages this.` };
  after(() => sendEmail({
    to: email,
    subject: `${user.name} invited you to manage ${found.name}`,
    heading: `Help manage ${found.name}`,
    lines: [
      `${user.name} would like you to manage ${found.name} on Athom with them.`,
      `Log in or create an account with this email address (${email}) to accept. The invitation works for ${INVITE_DAYS} days.`,
      "If you don't know this person, ignore this email.",
    ],
    cta: { label: "See the invitation", path: `/manage/${token}` },
  }));
  revalidatePath(managersPath(place));
  return { invited: email };
}

/** The owner removes a manager or cancels an invitation, or a manager leaves. Access ends right away. */
export async function removeManager(id: string): Promise<ManagerState> {
  const { user } = await requireOwner();
  const row = isUuid(id) ? await db.query.propertyManager.findFirst({
    where: eq(propertyManager.id, id), with: { property: { columns: { ownerId: true } }, building: { columns: { ownerId: true } } },
  }) : null;
  const leaving = !!row && row.userId === user.id;
  if (!row || (!leaving && (row.property ?? row.building)?.ownerId !== user.id)) return { error: "Manager not found." };
  await db.delete(propertyManager).where(eq(propertyManager.id, id));
  revalidatePath("/dashboard");
  if (leaving) redirect("/dashboard?saved=left");
  revalidatePath(managersPath(row.buildingId ? { kind: "building", id: row.buildingId } : { kind: "property", id: row.propertyId! }));
}

export async function acceptInvite(token: string): Promise<ManagerState> {
  const { user } = await requireUser(`/manage/${token}`);
  const invite = await inviteFor(token);
  if (!invite) return { error: "This invitation has expired or was cancelled. Ask the owner for a new one." };
  if (invite.email !== user.email.toLowerCase()) return { error: `This invitation is for ${invite.email}. Log in with that account to accept it.` };
  const done = await db.update(propertyManager).set({ userId: user.id, token: null, acceptedAt: new Date() })
    .where(and(eq(propertyManager.id, invite.id), eq(propertyManager.token, token), isNull(propertyManager.userId))).returning({ id: propertyManager.id });
  if (!done.length) return { error: "This invitation was just used or cancelled." };
  if (user.role !== "owner") {
    // The dashboard is for owner accounts, so a renter's account becomes one (as in becomeOwner).
    await db.update(userTable).set({ role: "owner" }).where(eq(userTable.id, user.id));
    await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
  }
  after(() => sendEmail({
    to: invite.owner.email,
    subject: `${user.name} now manages ${invite.name}`,
    heading: `${user.name} accepted your invitation`,
    lines: [`${user.name} (${user.email}) can now manage ${invite.name} with you. You can remove them at any time.`],
    cta: { label: "See who manages it", path: managersPath(invite.place) },
  }));
  revalidatePath("/dashboard");
  redirect("/dashboard?saved=joined");
}

import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { propertyManager } from "@/db/schema";

/** What someone manages: a standalone property, or a building with all its units. */
export type ManagedPlace = { kind: "property" | "building"; id: string };

export const INVITE_DAYS = 14;
export const isExpired = (invitedAt: Date) => Date.now() - invitedAt.getTime() > INVITE_DAYS * 864e5;
export const managersPath = ({ kind, id }: ManagedPlace) => `/dashboard/${kind === "building" ? "buildings" : "properties"}/${id}/managers`;

/** An invitation that can still be accepted, or null. */
export async function inviteFor(token: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  const owner = { columns: { name: true, email: true, suspendedAt: true } } as const;
  const row = await db.query.propertyManager.findFirst({
    where: eq(propertyManager.token, token),
    with: { property: { columns: { id: true, title: true }, with: { owner } }, building: { columns: { id: true, name: true }, with: { owner } } },
  });
  const at = row?.building ?? row?.property;
  if (!row || !at || row.userId || isExpired(row.invitedAt) || at.owner.suspendedAt) return null;
  const place: ManagedPlace = { kind: row.building ? "building" : "property", id: at.id };
  return { id: row.id, email: row.email, owner: at.owner, place, name: "name" in at ? at.name : at.title };
}

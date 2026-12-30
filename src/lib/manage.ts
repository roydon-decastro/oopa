import "server-only";
import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { building, property, propertyManager, user } from "@/db/schema";

// Who can manage a property: its owner, and the people who accepted the owner's invitation. A building's managers
// manage all its units. Invitations nobody accepted yet have no user_id, so they never match here.

/** For a query on `property`: the ones this user owns or manages. */
export const manages = (userId: string): SQL => or(
  eq(property.ownerId, userId),
  inArray(property.id, db.select({ id: propertyManager.propertyId }).from(propertyManager).where(eq(propertyManager.userId, userId))),
  inArray(property.buildingId, db.select({ id: propertyManager.buildingId }).from(propertyManager).where(eq(propertyManager.userId, userId))),
)!;

/** For a query on `building`: the ones this user owns or manages. */
export const managesBuilding = (userId: string): SQL => or(
  eq(building.ownerId, userId),
  inArray(building.id, db.select({ id: propertyManager.buildingId }).from(propertyManager).where(eq(propertyManager.userId, userId))),
)!;

export async function canManage(userId: string, propertyId: string): Promise<boolean> {
  return !!(await db.query.property.findFirst({ where: and(eq(property.id, propertyId), manages(userId)), columns: { id: true } }));
}

/**
 * Whether the user is on the owner's side of an application, booking or issue. A manager who is also the renter in it
 * (such as a caretaker who lives in the building) is only the renter there, so they can't approve or confirm their own.
 */
export async function onOwnersSide(userId: string, record: { propertyId: string; renterId: string | null }): Promise<boolean> {
  return record.renterId !== userId && canManage(userId, record.propertyId);
}

/** The owner's and managers' email addresses, for news about a property. `renterId` is left out when they're also a manager. */
export async function teamEmails(propertyId: string, renterId?: string | null): Promise<string[]> {
  const p = await db.query.property.findFirst({
    where: eq(property.id, propertyId), columns: { buildingId: true }, with: { owner: { columns: { email: true } } },
  });
  if (!p) return [];
  const managers = await db.select({ id: user.id, email: user.email }).from(propertyManager).innerJoin(user, eq(user.id, propertyManager.userId))
    .where(and(isNull(user.suspendedAt), or(eq(propertyManager.propertyId, propertyId), p.buildingId ? eq(propertyManager.buildingId, p.buildingId) : undefined)));
  return [...new Set([p.owner.email, ...managers.filter((m) => m.id !== renterId).map((m) => m.email)])];
}

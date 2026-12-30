import "server-only";
import { and, desc, eq, gte, isNotNull, lt, notExists } from "drizzle-orm";
import { db } from "@/db";
import { application, booking, inspection, issue, issueMessage, property } from "@/db/schema";
import { isUuid } from "./booking";
import { onOwnersSide } from "./manage";
import { addDays, todayPH } from "./stay";

/** Guests can still raise an issue this many days after checking out, e.g. for a deposit or something left behind. */
const DAYS_AFTER_STAY = 7;
/** Longer for a lease: its deposit is often returned a month after the move-out inspection. */
const DAYS_AFTER_LEASE = 60;

/** The places a user rents, so can raise issues about: approved applications until 60 days after the move-out inspection, and confirmed stays until a week after check-out. */
export async function rentedUnits(userId: string) {
  const cols = { id: property.id, title: property.title };
  const [leases, stays] = await Promise.all([
    db.select(cols).from(application).innerJoin(property, eq(property.id, application.propertyId))
      .where(and(eq(application.renterId, userId), eq(application.status, "approved"), notExists(
        db.select({ id: inspection.id }).from(inspection).where(and(
          eq(inspection.applicationId, application.id), eq(inspection.kind, "move_out"), isNotNull(inspection.sentAt), lt(inspection.inspectedOn, addDays(todayPH(), -DAYS_AFTER_LEASE)),
        )),
      ))).orderBy(desc(application.createdAt)),
    db.select(cols).from(booking).innerJoin(property, eq(property.id, booking.propertyId))
      .where(and(eq(booking.guestId, userId), eq(booking.status, "confirmed"), gte(booking.checkOut, addDays(todayPH(), -DAYS_AFTER_STAY)))),
  ]);
  return [...new Map([...leases, ...stays].map((u) => [u.id, u])).values()];
}

/** An issue as seen by the renter who raised it or the owner and managers of the place (isOwner), or null for anyone else. */
export async function issueFor(id: string, userId: string) {
  if (!isUuid(id)) return null;
  const contact = { columns: { id: true, name: true, email: true, phone: true } } as const;
  const row = await db.query.issue.findFirst({
    where: eq(issue.id, id),
    with: { renter: contact, property: { columns: { id: true, title: true, ownerId: true }, with: { owner: contact } } },
  });
  if (!row) return null;
  const isOwner = await onOwnersSide(userId, row);
  return isOwner || row.renterId === userId ? { ...row, isOwner } : null;
}

/** Every photo attached to issues on a unit or in a building, to remove the files when it's deleted. */
export async function issuePhotoUrls(at: { propertyId: string } | { buildingId: string }): Promise<string[]> {
  const where = "propertyId" in at ? eq(property.id, at.propertyId) : eq(property.buildingId, at.buildingId);
  const [issues, messages] = await Promise.all([
    db.select({ photos: issue.photos }).from(issue).innerJoin(property, eq(property.id, issue.propertyId)).where(where),
    db.select({ photos: issueMessage.photos }).from(issueMessage).innerJoin(issue, eq(issue.id, issueMessage.issueId))
      .innerJoin(property, eq(property.id, issue.propertyId)).where(where),
  ]);
  return [...issues, ...messages].flatMap((r) => r.photos);
}

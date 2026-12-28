import "server-only";
import { createHash } from "node:crypto";
import { and, asc, eq, gt, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { booking, property } from "@/db/schema";
import { DEFAULT_BNB_TEMPLATE } from "./bnb-template";
import { LessorProfile } from "./contract";
import { isBnb, stayTermsOf, todayPH, type StayParties, type Taken } from "./stay";
import { isPublicListing } from "./visibility";

export const isUuid = (s: string) => /^[0-9a-f-]{36}$/.test(s);

/** Upcoming nights nobody else can book. Dates only: never say who booked them. */
export function takenDates(propertyId: string): Promise<Taken[]> {
  return db.select({ checkIn: booking.checkIn, checkOut: booking.checkOut }).from(booking)
    .where(and(eq(booking.propertyId, propertyId), inArray(booking.status, ["confirmed", "blocked"]), gt(booking.checkOut, todayPH())))
    .orderBy(asc(booking.checkIn));
}

/** A published bed and breakfast unit with everything needed to book it, or null. */
export async function bookableUnit(id: string) {
  if (!isUuid(id)) return null;
  const p = await db.query.property.findFirst({
    where: eq(property.id, id),
    with: { owner: { columns: { id: true, name: true, email: true, phone: true, suspendedAt: true, bnbTemplate: true, lessorProfile: true } } },
  });
  if (!p || !isBnb(p) || p.nightlyRatePhp == null || !isPublicListing(p) || p.owner.suspendedAt) return null;
  const propertyAddress = [p.street, p.barangay, p.city, p.province].filter(Boolean).join(", ");
  const parties: StayParties = {
    hostName: p.owner.name,
    hostAddress: LessorProfile.safeParse(p.owner.lessorProfile ?? {}).data?.address || propertyAddress,
    hostContact: p.owner.phone || p.owner.email,
    property: p.title,
    propertyAddress,
  };
  const template = p.owner.bnbTemplate ?? DEFAULT_BNB_TEMPLATE;
  const terms = stayTermsOf(p);
  // Changes whenever the host edits the price, terms or agreement, so a guest never signs something they didn't see.
  const version = createHash("sha256").update(JSON.stringify([p.nightlyRatePhp, terms, parties, template])).digest("hex").slice(0, 32);
  return { ...p, nightlyRatePhp: p.nightlyRatePhp, terms, parties, template, version };
}

/** Confirmed stays that haven't ended, on one unit or across a building. Deleting or re-purposing would strand those guests. */
export async function openStays(at: { propertyId: string } | { buildingId: string }): Promise<number> {
  const rows = await db.select({ id: booking.id }).from(booking).innerJoin(property, eq(property.id, booking.propertyId))
    .where(and("propertyId" in at ? eq(property.id, at.propertyId) : eq(property.buildingId, at.buildingId), eq(booking.status, "confirmed"), gte(booking.checkOut, todayPH())));
  return rows.length;
}

/** True when the database refused a booking because its dates overlap a confirmed or blocked one. */
export function isOverlapError(e: unknown): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined; x; x = x.cause as typeof x) if (x.code === "23P01") return true;
  return false;
}

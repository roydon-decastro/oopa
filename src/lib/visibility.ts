import { and, eq, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { property } from "@/db/schema";
import { shortDate, todayPH } from "./stay";

type Listing = { status: string; removedAt: Date | null; vacantFrom: string | null };

// A listing renters can see: published by the owner, or still occupied but posted with the date it becomes free,
// and not taken down by an admin.
export const publicListing = (): SQL =>
  and(or(eq(property.status, "active"), and(eq(property.status, "rented"), isNotNull(property.vacantFrom))), isNull(property.removedAt))!;
export const isPublicListing = (p: Listing) => (p.status === "active" || isPosted(p)) && !p.removedAt;

/** Occupied now, but already shown to renters with the date it becomes free. */
export const isPosted = (p: { status: string; vacantFrom: string | null }) => p.status === "rented" && p.vacantFrom != null;

/** The first day someone can move in, when that is still to come. Null means now. */
export function opensOn(p: { status: string; vacantFrom: string | null; availableFrom: string | null }): string | null {
  const d = p.status === "rented" ? p.vacantFrom : p.availableFrom;
  return d && d > todayPH() ? d : null;
}

/** "Available Jan 5, 2027", or null when it's free now. */
export const opensLabel = (p: Parameters<typeof opensOn>[0]) => {
  const d = opensOn(p);
  return d ? `Available ${shortDate(d)}` : null;
};

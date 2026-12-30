import "server-only";
import { and, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { application, meterReading, property } from "@/db/schema";
import { manages } from "./manage";
import { billsOf, inOrder, tenantsOf, type Tenancy } from "./bill";
import { isUuid } from "./booking";
import { todayPH } from "./stay";

/** Units with their readings, bills and the renters those belong to. */
async function unitsWithBills(where: SQL | undefined) {
  const units = await db.query.property.findMany({
    where, orderBy: [property.title],
    with: {
      building: true,
      owner: { columns: { id: true, name: true, email: true, phone: true, billSettings: true } },
      readings: { orderBy: desc(meterReading.readingDate) },
      applications: {
        where: eq(application.status, "approved"),
        columns: { id: true, renterId: true, moveInDate: true, createdAt: true },
        with: { renter: { columns: { name: true } }, inspections: { columns: { kind: true, inspectedOn: true, sentAt: true } } },
      },
    },
  });
  return units.map(({ applications, ...u }) => {
    const perBed = u.bedsTotal != null;
    const tenancies = inOrder(applications.map((a): Tenancy => {
      const checked = (kind: string) => a.inspections.find((i) => i.kind === kind && i.sentAt)?.inspectedOn ?? null;
      return {
        applicationId: a.id, renterId: a.renterId, renterName: a.renter.name,
        // The move-in checklist says when they really moved in; until then, the date on their application.
        start: checked("move_in") ?? a.moveInDate ?? a.createdAt.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }),
        end: checked("move_out"),
      };
    }), perBed);
    return { ...u, perBed, tenancies, bills: billsOf(u.readings, tenancies, { perBed, today: todayPH() }) };
  });
}
export type BillingUnit = Awaited<ReturnType<typeof unitsWithBills>>[number];

/** The units a user owns or manages. */
export const ownerUnits = (userId: string, propertyId?: string) =>
  unitsWithBills(and(manages(userId), propertyId ? eq(property.id, propertyId) : undefined));

/** The places a renter rents or rented, with only the readings and bills from their own time there. */
export async function renterUnits(renterId: string) {
  const apps = await db.select({ id: application.propertyId }).from(application)
    .where(and(eq(application.renterId, renterId), eq(application.status, "approved")));
  if (!apps.length) return [];
  const units = await unitsWithBills(inArray(property.id, apps.map((a) => a.id)));
  return units.map((u) => {
    const mine = (ts: Tenancy[]) => ts.some((t) => t.renterId === renterId);
    return {
      ...u,
      readings: u.readings.filter((r) => mine(tenantsOf(r, u.tenancies, u.perBed))),
      bills: u.bills.filter((b) => mine(b.tenants)),
      movedOut: u.tenancies.find((t) => t.renterId === renterId)?.end ?? null,
    };
  });
}

/** A bill as seen by the unit's owner and managers, or a renter it belongs to. Null for anyone else. */
export async function billFor(id: string, userId: string) {
  if (!isUuid(id)) return null;
  const [row] = await db.select({ propertyId: meterReading.propertyId, manager: sql<boolean>`${manages(userId)}` }).from(meterReading)
    .innerJoin(property, eq(property.id, meterReading.propertyId))
    .leftJoin(application, and(eq(application.propertyId, property.id), eq(application.renterId, userId), eq(application.status, "approved")))
    .where(and(eq(meterReading.id, id), or(manages(userId), eq(application.renterId, userId))));
  if (!row) return null;
  const [unit] = await unitsWithBills(eq(property.id, row.propertyId));
  const bill = unit?.bills.find((b) => b.id === id);
  if (!bill) return null;
  const me = bill.tenants.find((t) => t.renterId === userId);
  // For the owner and managers. A manager who rents the unit is only the renter on their own bill.
  const isOwner = row.manager && !me;
  if (!isOwner && !me) return null;
  // Roommates share a room's bill, but don't get each other's names from it.
  const accountName = isOwner ? bill.tenants.map((t) => t.renterName).join(", ") || "Tenant" : me!.renterName;
  return { bill, unit, isOwner, accountName };
}

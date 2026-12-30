import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { application, inspection, inspectionPhoto, property } from "@/db/schema";
import { isUuid } from "./booking";
import type { InspectionKind } from "./inspection";
import { onOwnersSide } from "./manage";

/** An application with its checklists and move-out request, as seen by its renter, or the unit's owner and managers (isOwner). Null for anyone else. */
export async function tenancyFor(applicationId: string, userId: string) {
  if (!isUuid(applicationId)) return null;
  const contact = { columns: { id: true, name: true, email: true, phone: true } } as const;
  const row = await db.query.application.findFirst({
    where: eq(application.id, applicationId),
    columns: { id: true, renterId: true, status: true, moveInDate: true },
    with: {
      renter: contact, moveOut: true,
      property: { with: { owner: contact, building: true } },
      inspections: { with: { photos: { orderBy: asc(inspectionPhoto.createdAt) } } },
    },
  });
  if (!row) return null;
  const isOwner = await onOwnersSide(userId, { propertyId: row.property.id, renterId: row.renterId });
  if (!isOwner && row.renterId !== userId) return null;
  const { inspections, ...rest } = row;
  const checklist = (kind: InspectionKind) => inspections.find((i) => i.kind === kind) ?? null;
  return { ...rest, isOwner, move_in: checklist("move_in"), move_out: checklist("move_out") };
}
export type Tenancy = NonNullable<Awaited<ReturnType<typeof tenancyFor>>>;

/** Every checklist photo on a unit or in a building, to remove the files when it's deleted. */
export async function inspectionPhotoUrls(at: { propertyId: string } | { buildingId: string }): Promise<string[]> {
  const rows = await db.select({ url: inspectionPhoto.url }).from(inspectionPhoto)
    .innerJoin(inspection, eq(inspection.id, inspectionPhoto.inspectionId))
    .innerJoin(application, eq(application.id, inspection.applicationId))
    .innerJoin(property, eq(property.id, application.propertyId))
    .where("propertyId" in at ? eq(property.id, at.propertyId) : eq(property.buildingId, at.buildingId));
  return rows.map((r) => r.url);
}

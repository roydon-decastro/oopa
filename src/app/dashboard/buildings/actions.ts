"use server";

import { and, asc, eq, gte, inArray, isNotNull, isNull, max, ne, notExists, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { application, booking, building, buildingPhoto, meterReading, property, propertyPhoto, type Building } from "@/db/schema";
import { managesBuilding } from "@/lib/manage";
import { requireOwner } from "@/lib/session";
import { checkPhotos, photosFrom } from "@/lib/photos";
import { deletePhoto as removeFile, uploadPhoto } from "@/lib/storage";
import { parseUtilities } from "@/lib/utility-input";
import { parseRules } from "@/lib/dorm";
import { parseLeaseTerms } from "@/lib/lease";
import { inspectionPhotoUrls } from "@/lib/inspection-access";
import { issuePhotoUrls } from "@/lib/issue-access";
import { openStays } from "@/lib/booking";
import { DEFAULT_STAY, NightlyRate, vacantFromProblem } from "@/lib/stay";
import { MAX_FLOORS, MAX_UNITS, isCommercial, unitTitle, unitsOnFloor, type FloorPlan } from "@/lib/units";

export type BuildingFormState = { error?: string } | undefined;

const BuildingInput = z.object({
  name: z.string().trim().min(2, "Enter the building name.").max(120),
  description: z.string().trim().max(5000).default(""),
  street: z.string().trim().max(200).optional(),
  barangay: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2, "Enter the city or municipality.").max(120),
  province: z.string().trim().min(2, "Choose a province.").max(120),
  amenities: z.array(z.string().max(60)).max(30),
});

const opt = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).optional());

// Defaults applied to every generated unit; each unit can be edited afterwards.
const UnitTemplate = z.object({
  floors: z.coerce.number().int().min(1, "At least 1 floor.").max(60),
  unitsPerFloor: z.coerce.number().int().min(0).max(40),
  type: z.enum(["condo", "apartment", "house", "townhouse", "room", "bedspace", "commercial"]),
  monthlyRentPhp: z.coerce.number({ message: "Enter the monthly rent." }).positive("Monthly rent must be more than ₱0."),
  depositMonths: z.coerce.number().int().min(0).max(12),
  advanceMonths: z.coerce.number().int().min(0).max(12),
  bedrooms: z.coerce.number().int().min(0).max(50),
  bathrooms: z.coerce.number().int().min(0).max(50),
  floorAreaSqm: opt,
  furnishing: z.preprocess((v) => v || undefined, z.enum(["unfurnished", "semi", "fully"]).optional()),
  petsAllowed: z.preprocess((v) => v === "on", z.boolean()),
  minLeaseMonths: z.coerce.number().int().min(1).max(120),
  publish: z.preprocess((v) => v === "on", z.boolean()),
});

// Dormitory rooms: rented per bed.
const DormTemplate = z.object({
  bedsPerRoom: z.coerce.number({ message: "Enter how many beds each room has." }).int().min(1, "At least 1 bed per room.").max(50),
});

// Commercial units (shops, offices) in a mixed-use building.
const CommercialTemplate = z.object({
  commercialRentPhp: z.coerce.number({ message: "Enter the monthly rent for the commercial units." }).positive("Enter the monthly rent for the commercial units."),
  commercialAreaSqm: opt,
});

const PerFloor = z.array(z.coerce.number().int().min(0).max(40, "At most 40 units per floor."));

/** Units on each floor: the same everywhere, or set floor by floor when the owner says floors differ. */
function floorPlans(formData: FormData, floors: number, perFloor: number): FloorPlan[] | { error: string } {
  if (formData.get("customFloors") !== "on") {
    return Array.from({ length: floors }, (_, i) => ({ floor: i + 1, units: perFloor, commercial: 0 }));
  }
  const units = PerFloor.safeParse(formData.getAll("floorUnits"));
  const commercial = PerFloor.safeParse(formData.getAll("floorCommercial"));
  if (!units.success || !commercial.success || units.data.length !== floors || commercial.data.length !== floors) {
    return { error: "Enter how many units each floor has (0 to 40)." };
  }
  return units.data.map((n, i) => ({ floor: i + 1, units: n, commercial: commercial.data[i] }));
}

function parseBuilding(formData: FormData) {
  return BuildingInput.safeParse({ ...Object.fromEntries(formData), amenities: formData.getAll("amenities").map(String) });
}

/** A building this user owns or manages. */
async function managedBuilding(id: string, userId: string) {
  const row = await db.query.building.findFirst({
    where: and(eq(building.id, id), managesBuilding(userId)),
    with: { photos: true },
  });
  if (!row) throw new Error("Building not found.");
  return row;
}

async function saveBuildingPhotos(buildingId: string, ownerId: string, files: File[]) {
  if (!files.length) return;
  const [{ top }] = await db.select({ top: max(buildingPhoto.position) }).from(buildingPhoto).where(eq(buildingPhoto.buildingId, buildingId));
  let pos = (top ?? -1) + 1;
  for (const file of files) {
    const url = await uploadPhoto(file, `${ownerId}/buildings/${buildingId}`);
    await db.insert(buildingPhoto).values({ buildingId, url, position: pos++ });
  }
}

export async function createBuilding(_prev: BuildingFormState, formData: FormData): Promise<BuildingFormState> {
  const { user } = await requireOwner();
  const b = parseBuilding(formData);
  if (!b.success) return { error: b.error.issues[0].message };
  const dorm = formData.get("isDormitory") === "on";
  if (dorm) formData.set("type", "bedspace");
  const t = UnitTemplate.safeParse(Object.fromEntries(formData));
  if (!t.success) return { error: t.error.issues[0].message };
  const d = dorm ? DormTemplate.safeParse(Object.fromEntries(formData)) : null;
  if (d && !d.success) return { error: d.error.issues[0].message };
  const bedsTotal = d?.success ? d.data.bedsPerRoom : null;
  const rules = parseRules(formData);
  const lease = parseLeaseTerms(formData);
  if ("error" in lease) return { error: lease.error };
  const util = parseUtilities(formData);
  if ("error" in util) return { error: util.error };
  const plans = floorPlans(formData, t.data.floors, t.data.unitsPerFloor);
  if ("error" in plans) return plans;
  const newUnits = plans.flatMap((p) => unitsOnFloor(p));
  if (newUnits.length === 0) return { error: `Add at least 1 ${dorm ? "room" : "unit"}.` };
  if (newUnits.length > MAX_UNITS) return { error: `That's more than ${MAX_UNITS} ${dorm ? "rooms" : "units"}. Please contact us for very large buildings.` };
  const c = newUnits.some((u) => u.commercial) ? CommercialTemplate.safeParse(Object.fromEntries(formData)) : null;
  if (c && !c.success) return { error: c.error.issues[0].message };
  const files = photosFrom(formData);
  const photoErr = checkPhotos(files);
  if (photoErr) return { error: photoErr };

  const { floors, publish, ...unit } = t.data;
  const [row] = await db.insert(building).values({ ...b.data, ...util.data, ...rules, ...lease, isDormitory: dorm, ownerId: user.id, floors })
    .returning({ id: building.id });

  const units = newUnits.map(({ label, floor, commercial }) => {
    const kind = commercial && c?.success
      ? {
          type: "commercial" as const, monthlyRentPhp: c.data.commercialRentPhp, floorAreaSqm: c.data.commercialAreaSqm,
          bedrooms: 0, bathrooms: 1, furnishing: undefined, petsAllowed: false, bedsTotal: null,
        }
      : { bedsTotal };
    const values = { ...unit, ...kind };
    return {
      ...values,
      ownerId: user.id,
      buildingId: row.id,
      unitLabel: label,
      floor,
      title: unitTitle(b.data.name, label, values.type, dorm),
      bedsTaken: 0,
      status: publish ? ("active" as const) : ("draft" as const),
      street: b.data.street,
      barangay: b.data.barangay,
      city: b.data.city,
      province: b.data.province,
    };
  });
  await db.insert(property).values(units);
  await saveBuildingPhotos(row.id, user.id, files);
  revalidatePath("/dashboard");
  redirect(`/dashboard/buildings/${row.id}?created=${units.length}`);
}

export async function updateBuilding(id: string, _prev: BuildingFormState, formData: FormData): Promise<BuildingFormState> {
  const { user } = await requireOwner();
  const existing = await managedBuilding(id, user.id);
  const b = parseBuilding(formData);
  if (!b.success) return { error: b.error.issues[0].message };
  const util = parseUtilities(formData);
  if ("error" in util) return { error: util.error };
  const files = photosFrom(formData);
  const photoErr = checkPhotos(files, existing.photos.length);
  if (photoErr) return { error: photoErr };

  const lease = parseLeaseTerms(formData);
  if ("error" in lease) return { error: lease.error };
  await db.update(building).set({ ...b.data, ...util.data, ...parseRules(formData), ...lease }).where(eq(building.id, id));
  // Keep every unit's address and title in sync with the building.
  const units = await db.select({ id: property.id, unitLabel: property.unitLabel, type: property.type }).from(property).where(eq(property.buildingId, id));
  for (const u of units) {
    await db.update(property).set({
      title: unitTitle(b.data.name, u.unitLabel ?? "", u.type, existing.isDormitory),
      street: b.data.street, barangay: b.data.barangay, city: b.data.city, province: b.data.province,
    }).where(eq(property.id, u.id));
  }
  await saveBuildingPhotos(id, existing.ownerId, files);
  revalidatePath(`/dashboard/buildings/${id}`);
  revalidatePath(`/buildings/${id}`);
  redirect(`/dashboard/buildings/${id}?saved=1`);
}

type Sibling = typeof property.$inferSelect;

const money = z.preprocess((v) => (v === "" || v == null ? undefined : v),
  z.coerce.number().positive("Rent must be more than ₱0.").max(10_000_000, "That rent is too high.").optional());

/** A new draft unit, copying rent and size from the most similar unit of the same kind (same position on the nearest lower floor). */
function newUnit(b: Building, siblings: Sibling[], u: { label: string; floor: number; commercial: boolean }, rent?: number) {
  const alike = siblings.filter((s) => s.type !== "bnb" && isCommercial(s) === u.commercial).sort((x, y) => (y.floor ?? 0) - (x.floor ?? 0));
  const template = alike.find((s) => s.unitLabel?.slice(-2) === u.label.slice(-2)) ?? alike[0];
  const monthlyRentPhp = rent ?? template?.monthlyRentPhp;
  if (!monthlyRentPhp) return { error: `Enter the monthly rent for the ${u.commercial ? "commercial units" : b.isDormitory ? "rooms" : "units"}.` };
  const type = u.commercial ? "commercial" as const : template?.type ?? (b.isDormitory ? "bedspace" as const : "apartment" as const);
  return {
    values: {
      ownerId: b.ownerId, buildingId: b.id, unitLabel: u.label, floor: u.floor, status: "draft" as const, type,
      title: unitTitle(b.name, u.label, type, b.isDormitory),
      bedsTotal: u.commercial ? null : template ? template.bedsTotal : b.isDormitory ? 4 : null, bedsTaken: 0,
      monthlyRentPhp,
      depositMonths: template?.depositMonths ?? 2, advanceMonths: template?.advanceMonths ?? 1,
      bedrooms: template?.bedrooms ?? (u.commercial || b.isDormitory ? 0 : 1), bathrooms: template?.bathrooms ?? 1,
      floorAreaSqm: template?.floorAreaSqm, furnishing: template?.furnishing, petsAllowed: template?.petsAllowed ?? false,
      minLeaseMonths: template?.minLeaseMonths ?? 12,
      street: b.street, barangay: b.barangay, city: b.city, province: b.province,
    },
  };
}

/** Adds one unit, copying rent and size from a similar unit. */
export async function addUnit(buildingId: string, _prev: BuildingFormState, formData: FormData): Promise<BuildingFormState> {
  const { user } = await requireOwner();
  const b = await managedBuilding(buildingId, user.id);
  const commercial = formData.get("commercial") === "on";
  const word = b.isDormitory && !commercial ? "room" : "unit";
  const label = String(formData.get("unitLabel") ?? "").trim();
  const floor = Number(formData.get("floor"));
  if (!label || label.length > 20) return { error: `Enter a ${word} number, e.g. 106.` };
  if (!Number.isInteger(floor) || floor < 1 || floor > MAX_FLOORS) return { error: "Enter a valid floor number." };
  const rent = money.safeParse(formData.get("rent"));
  if (!rent.success) return { error: rent.error.issues[0].message };

  const siblings = await db.query.property.findMany({ where: eq(property.buildingId, buildingId), orderBy: asc(property.unitLabel) });
  if (siblings.some((s) => s.unitLabel === label)) return { error: `${word === "room" ? "Room" : "Unit"} ${label} already exists.` };
  const unit = newUnit(b, siblings, { label, floor, commercial }, rent.data);
  if ("error" in unit) return unit;
  await db.insert(property).values(unit.values);
  if (floor > b.floors) await db.update(building).set({ floors: floor }).where(eq(building.id, buildingId));
  revalidateBuilding(buildingId);
  return undefined;
}

const NewFloors = z.object({
  count: z.coerce.number().int().min(1, "Add at least 1 floor.").max(50, "Add up to 50 floors at a time."),
  units: z.coerce.number().int().min(0).max(40, "At most 40 per floor."),
  commercial: z.coerce.number().int().min(0).max(40, "At most 40 commercial units per floor."),
  rent: money,
  commercialRent: money,
});

/** Adds floors on top of the building, e.g. after it's been extended. Their units start as not listed. */
export async function addFloors(buildingId: string, _prev: BuildingFormState, formData: FormData): Promise<BuildingFormState> {
  const { user } = await requireOwner();
  const b = await managedBuilding(buildingId, user.id);
  const parsed = NewFloors.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const siblings = await db.query.property.findMany({ where: eq(property.buildingId, buildingId), orderBy: asc(property.unitLabel) });
  const top = Math.max(b.floors, ...siblings.map((s) => s.floor ?? 1));
  if (top + d.count > MAX_FLOORS) return { error: `A building can have up to ${MAX_FLOORS} floors.` };
  if (siblings.length + d.count * (d.units + d.commercial) > MAX_UNITS) return { error: `That's more than ${MAX_UNITS} units in one building. Please contact us for very large buildings.` };

  const used = new Set(siblings.map((s) => s.unitLabel ?? ""));
  const rows = [];
  for (let floor = top + 1; floor <= top + d.count; floor++) {
    for (const u of unitsOnFloor({ floor, units: d.units, commercial: d.commercial }, used)) {
      const unit = newUnit(b, siblings, u, u.commercial ? d.commercialRent : d.rent);
      if ("error" in unit) return unit;
      rows.push(unit.values);
    }
  }
  if (rows.length) await db.insert(property).values(rows);
  await db.update(building).set({ floors: top + d.count }).where(eq(building.id, buildingId));
  revalidateBuilding(buildingId);
  return undefined;
}

/** Removes the top floor when it has no units left. */
export async function removeTopFloor(buildingId: string) {
  const { user } = await requireOwner();
  const b = await managedBuilding(buildingId, user.id);
  const onTop = await db.$count(property, and(eq(property.buildingId, buildingId), gte(property.floor, b.floors)));
  if (b.floors <= 1 || onTop > 0) return;
  await db.update(building).set({ floors: b.floors - 1 }).where(eq(building.id, buildingId));
  revalidateBuilding(buildingId);
}

/**
 * Deletes units that don't exist in the real building. Units with history (occupied, any application, contract,
 * booking or meter reading) are kept, because deleting them would erase those records; the owner can mark them "not for rent".
 */
export async function deleteUnits(buildingId: string, unitIds: string[]): Promise<{ deleted: number; kept: string[] }> {
  const { user } = await requireOwner();
  await managedBuilding(buildingId, user.id);
  if (!unitIds.length) return { deleted: 0, kept: [] };
  const picked = await db.query.property.findMany({
    where: and(eq(property.buildingId, buildingId), inArray(property.id, unitIds)),
    columns: { id: true, unitLabel: true }, orderBy: asc(property.unitLabel), with: { photos: { columns: { url: true } } },
  });
  // The conditions are part of the DELETE so an application sent at the same moment is never lost.
  const gone = await db.delete(property).where(and(
    eq(property.buildingId, buildingId), inArray(property.id, unitIds),
    ne(property.status, "rented"), eq(property.bedsTaken, 0),
    notExists(db.select({ id: application.id }).from(application).where(eq(application.propertyId, property.id))),
    notExists(db.select({ id: booking.id }).from(booking).where(eq(booking.propertyId, property.id))),
    notExists(db.select({ id: meterReading.id }).from(meterReading).where(eq(meterReading.propertyId, property.id))),
  )).returning({ id: property.id });
  const deleted = new Set(gone.map((g) => g.id));
  await Promise.all(picked.filter((p) => deleted.has(p.id)).flatMap((p) => p.photos).map((ph) => removeFile(ph.url)));
  revalidateBuilding(buildingId);
  return { deleted: deleted.size, kept: picked.filter((p) => !deleted.has(p.id)).map((p) => p.unitLabel ?? "") };
}

function revalidateBuilding(id: string) {
  revalidatePath(`/dashboard/buildings/${id}`);
  revalidatePath(`/buildings/${id}`);
  revalidatePath("/dashboard");
}

export async function setUnitsStatus(buildingId: string, unitIds: string[], status: "draft" | "active" | "rented" | "archived") {
  const { user } = await requireOwner();
  await managedBuilding(buildingId, user.id);
  if (!unitIds.length) return;
  const where = and(eq(property.buildingId, buildingId), inArray(property.id, unitIds));
  // A bed and breakfast is never "occupied": its bookings show which nights are taken.
  await db.update(property).set({ status, vacantFrom: null }).where(and(where, isNull(property.bedsTotal), status === "rented" ? ne(property.type, "bnb") : undefined));
  // Per-bed rooms: "Mark full" fills every bed; listing a full room as vacant frees its beds.
  await db.update(property).set({
    status,
    vacantFrom: null,
    bedsTaken: status === "rented" ? sql`${property.bedsTotal}`
      : status === "active" ? sql`case when ${property.bedsTaken} >= ${property.bedsTotal} then 0 else ${property.bedsTaken} end`
      : sql`${property.bedsTaken}`,
  }).where(and(where, isNotNull(property.bedsTotal)));
  revalidateBuilding(buildingId);
}

/**
 * Marks units occupied but shows them to renters with the date they become free.
 * Bed and breakfasts and rooms that still have free beds are left alone and returned in `skipped`.
 */
export async function postOccupiedUnits(buildingId: string, unitIds: string[], date: string): Promise<{ error?: string; posted: number; skipped: string[] }> {
  const { user } = await requireOwner();
  await managedBuilding(buildingId, user.id);
  const problem = vacantFromProblem(date);
  if (problem || !unitIds.length) return { error: problem ?? undefined, posted: 0, skipped: [] };
  const where = and(eq(property.buildingId, buildingId), inArray(property.id, unitIds));
  const done = await db.update(property).set({ status: "rented", vacantFrom: date })
    .where(and(where, ne(property.type, "bnb"), or(isNull(property.bedsTotal), gte(property.bedsTaken, property.bedsTotal)))).returning({ id: property.id });
  const ok = new Set(done.map((d) => d.id));
  const picked = await db.query.property.findMany({ where, columns: { id: true, unitLabel: true }, orderBy: asc(property.unitLabel) });
  revalidateBuilding(buildingId);
  return { posted: ok.size, skipped: picked.filter((p) => !ok.has(p.id)).map((p) => p.unitLabel ?? "") };
}

export async function setUnitsRent(buildingId: string, unitIds: string[], rent: number) {
  const { user } = await requireOwner();
  await managedBuilding(buildingId, user.id);
  if (!unitIds.length || !(rent > 0) || rent > 10_000_000) return;
  await db.update(property).set({ monthlyRentPhp: rent })
    .where(and(eq(property.buildingId, buildingId), inArray(property.id, unitIds), ne(property.type, "bnb")));
  revalidateBuilding(buildingId);
}

/**
 * Turns units into bed and breakfasts at this price per night, or changes the price of ones that already are.
 * Occupied units, per-bed rooms and commercial units are left alone and returned in `skipped`.
 */
export async function setUnitsNightly(buildingId: string, unitIds: string[], rate: number): Promise<{ changed: number; skipped: string[] }> {
  const { user } = await requireOwner();
  const b = await managedBuilding(buildingId, user.id);
  const nightly = NightlyRate.safeParse(rate);
  if (!unitIds.length || !nightly.success) return { changed: 0, skipped: [] };
  const picked = await db.query.property.findMany({
    where: and(eq(property.buildingId, buildingId), inArray(property.id, unitIds)),
    columns: { id: true, unitLabel: true, type: true, stay: true }, orderBy: asc(property.unitLabel),
  });
  let changed = 0;
  const skipped: string[] = [];
  for (const u of picked) {
    const done = await db.update(property).set({
      type: "bnb", nightlyRatePhp: nightly.data, stay: u.stay ?? DEFAULT_STAY, title: unitTitle(b.name, u.unitLabel ?? "", "bnb", b.isDormitory),
    }).where(and(eq(property.id, u.id), ne(property.status, "rented"), isNull(property.bedsTotal), ne(property.type, "commercial"))).returning({ id: property.id });
    if (done.length) changed++; else skipped.push(u.unitLabel ?? "");
  }
  revalidateBuilding(buildingId);
  return { changed, skipped };
}

export async function deleteBuilding(id: string): Promise<BuildingFormState> {
  const { user } = await requireOwner();
  const b = await managedBuilding(id, user.id);
  if (b.ownerId !== user.id) return { error: "Only the owner can delete this building." };
  if (await openStays({ buildingId: id })) return { error: "Guests have confirmed bed and breakfast bookings in this building. Cancel those bookings first." };
  const unitPhotos = await db.select({ url: propertyPhoto.url }).from(propertyPhoto)
    .innerJoin(property, eq(property.id, propertyPhoto.propertyId)).where(eq(property.buildingId, id));
  const tenantPhotos = (await Promise.all([issuePhotoUrls({ buildingId: id }), inspectionPhotoUrls({ buildingId: id })])).flat();
  await db.delete(building).where(eq(building.id, id));
  await Promise.all([...[...b.photos, ...unitPhotos].map((p) => p.url), ...tenantPhotos].map(removeFile));
  revalidatePath("/dashboard");
  redirect("/dashboard?saved=deleted");
}

export async function deleteBuildingPhotos(buildingId: string, photoIds: string[]) {
  const { user } = await requireOwner();
  await managedBuilding(buildingId, user.id);
  const rows = await db.delete(buildingPhoto)
    .where(and(eq(buildingPhoto.buildingId, buildingId), inArray(buildingPhoto.id, photoIds))).returning();
  await Promise.all(rows.map((p) => removeFile(p.url)));
  revalidatePath(`/dashboard/buildings/${buildingId}/edit`);
}

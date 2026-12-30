"use server";

import { and, eq, inArray, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { building, property, propertyPhoto, user } from "@/db/schema";
import { manages } from "@/lib/manage";
import { requireOwner, requireUser } from "@/lib/session";
import { uploadPhoto, deletePhoto as removeFile } from "@/lib/storage";
import { checkPhotos, photosFrom } from "@/lib/photos";
import { parseUtilities } from "@/lib/utility-input";
import { auth } from "@/lib/auth";
import { parseBeds, parseRules, statusForBeds } from "@/lib/dorm";
import { parseLeaseTerms } from "@/lib/lease";
import { MAX_FLOORS, unitTitle } from "@/lib/units";
import { inspectionPhotoUrls } from "@/lib/inspection-access";
import { issuePhotoUrls } from "@/lib/issue-access";
import { openStays } from "@/lib/booking";
import { parseStay, vacantFromProblem } from "@/lib/stay";

export type FormState = { error?: string } | undefined;

const optionalNum = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).optional());

const PropertyInput = z.object({
  title: z.string().trim().min(5, "Title should be at least 5 characters.").max(120),
  description: z.string().trim().max(5000).default(""),
  type: z.enum(["condo", "apartment", "house", "townhouse", "room", "bedspace", "commercial", "bnb"]),
  bedrooms: z.coerce.number().int().min(0).max(50),
  bathrooms: z.coerce.number().int().min(0).max(50),
  floorAreaSqm: optionalNum,
  furnishing: z.preprocess((v) => v || undefined, z.enum(["unfurnished", "semi", "fully"]).optional()),
  petsAllowed: z.preprocess((v) => v === "on", z.boolean()),
  availableFrom: z.preprocess((v) => v || undefined, z.string().date().optional()),
  street: z.string().trim().max(200).optional(),
  barangay: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2, "Enter the city or municipality.").max(120),
  province: z.string().trim().min(2, "Choose a province.").max(120),
  amenities: z.array(z.string().max(60)).max(30),
});

const MonthlyInput = z.object({
  monthlyRentPhp: z.coerce.number({ message: "Enter the monthly rent." }).positive("Monthly rent must be more than ₱0."),
  depositMonths: z.coerce.number().int().min(0).max(12),
  advanceMonths: z.coerce.number().int().min(0).max(12),
  minLeaseMonths: z.coerce.number().int().min(1).max(120),
});

/**
 * The listing form's values. Bed and breakfast units have a nightly price and stay settings; everything else has a
 * monthly rent, lease terms, utilities and house rules. Only the fields for the chosen type are returned, so switching
 * a unit to bed and breakfast and back keeps its lease settings.
 */
function parse(formData: FormData) {
  const base = PropertyInput.safeParse({ ...Object.fromEntries(formData), amenities: formData.getAll("amenities").map(String) });
  if (!base.success) return { error: base.error.issues[0].message };
  if (base.data.type === "bnb") {
    const stay = parseStay(formData);
    if ("error" in stay) return stay;
    return { data: { ...base.data, ...stay, bedsTotal: null, bedsTaken: 0 } };
  }
  const monthly = MonthlyInput.safeParse(Object.fromEntries(formData));
  if (!monthly.success) return { error: monthly.error.issues[0].message };
  const util = parseUtilities(formData, true);
  if ("error" in util) return { error: util.error };
  const beds = parseBeds(formData, base.data.type);
  if ("error" in beds) return { error: beds.error };
  const lease = parseLeaseTerms(formData);
  if ("error" in lease) return { error: lease.error };
  return { data: { ...base.data, ...monthly.data, ...util.data, ...beds, ...parseRules(formData), ...lease } };
}

async function savePhotos(propertyId: string, ownerId: string, files: File[]) {
  if (!files.length) return;
  const [{ top }] = await db
    .select({ top: max(propertyPhoto.position) })
    .from(propertyPhoto)
    .where(eq(propertyPhoto.propertyId, propertyId));
  let pos = (top ?? -1) + 1;
  for (const file of files) {
    const url = await uploadPhoto(file, `${ownerId}/${propertyId}`);
    await db.insert(propertyPhoto).values({ propertyId, url, position: pos++ });
  }
}

/** A property this user owns or manages. */
async function managedProperty(id: string, userId: string) {
  const row = await db.query.property.findFirst({
    where: and(eq(property.id, id), manages(userId)),
    with: { photos: true },
  });
  if (!row) throw new Error("Property not found.");
  return row;
}

export async function createProperty(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user: me } = await requireOwner();
  const parsed = parse(formData);
  if ("error" in parsed) return { error: parsed.error };
  const values = parsed.data;
  const files = photosFrom(formData);
  const photoErr = checkPhotos(files);
  if (photoErr) return { error: photoErr };

  const publish = formData.get("intent") === "publish";
  const [row] = await db
    .insert(property)
    .values({ monthlyRentPhp: 0, ...values, ownerId: me.id, status: statusForBeds(publish ? "active" : "draft", values) })
    .returning({ id: property.id });
  await savePhotos(row.id, me.id, files);
  revalidatePath("/dashboard");
  redirect(`/dashboard?saved=${publish ? "published" : "draft"}`);
}

export async function updateProperty(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user: me } = await requireOwner();
  const existing = await managedProperty(id, me.id);

  // Units in a building take their title and address from the building.
  let unitFields: { unitLabel: string; floor: number } | undefined;
  let topFloor = 0;
  if (existing.buildingId) {
    const b = await db.query.building.findFirst({ where: eq(building.id, existing.buildingId) });
    if (!b) return { error: "Building not found." };
    const label = String(formData.get("unitLabel") ?? existing.unitLabel ?? "").trim();
    const floor = Number(formData.get("floor") ?? existing.floor);
    if (!label || label.length > 20) return { error: "Enter a unit number." };
    if (!Number.isInteger(floor) || floor < 1 || floor > MAX_FLOORS) return { error: "Enter a valid floor number." };
    if (label !== existing.unitLabel) {
      const clash = await db.query.property.findFirst({
        where: and(eq(property.buildingId, b.id), eq(property.unitLabel, label)),
      });
      if (clash) return { error: `Unit ${label} already exists in this building.` };
    }
    unitFields = { unitLabel: label, floor };
    formData.set("title", unitTitle(b.name, label, String(formData.get("type") ?? existing.type), b.isDormitory));
    topFloor = b.floors;
    for (const k of ["street", "barangay", "city", "province"] as const) formData.set(k, b[k] ?? "");
  }

  const parsed = parse(formData);
  if ("error" in parsed) return { error: parsed.error };
  const values = parsed.data;
  if (values.type === "bnb" && existing.type !== "bnb" && (existing.status === "rented" || existing.bedsTaken > 0)) {
    return { error: "Someone is living here. Mark it vacant before you use it as a bed and breakfast." };
  }
  if (values.type !== "bnb" && existing.type === "bnb") {
    if (await openStays({ propertyId: id })) return { error: "This unit still has confirmed bed and breakfast bookings. Cancel them, or change the type after they end." };
  }
  // The form of an occupied unit asks when it becomes free instead of "Available from". Blank keeps it hidden.
  let vacantFrom = existing.vacantFrom;
  if (existing.status === "rented" && formData.has("vacantFrom")) {
    vacantFrom = String(formData.get("vacantFrom")) || null;
    const problem = vacantFrom && vacantFrom !== existing.vacantFrom ? vacantFromProblem(vacantFrom) : null;
    if (problem) return { error: problem };
  }
  const files = photosFrom(formData);
  const photoErr = checkPhotos(files, existing.photos.length);
  if (photoErr) return { error: photoErr };

  const intent = formData.get("intent");
  const status = statusForBeds(intent === "publish" ? "active" : intent === "draft" ? "draft" : existing.status, values);
  await db.update(property).set({
    ...values, ...unitFields, status, vacantFrom: status === "rented" ? vacantFrom : null,
    availableFrom: formData.has("availableFrom") ? values.availableFrom ?? null : existing.availableFrom,
  }).where(eq(property.id, id));
  if (existing.buildingId && unitFields && unitFields.floor > topFloor) {
    await db.update(building).set({ floors: unitFields.floor }).where(eq(building.id, existing.buildingId));
  }
  await savePhotos(id, existing.ownerId, files);
  revalidatePath("/dashboard");
  revalidatePath(`/listings/${id}`);
  if (existing.buildingId) {
    revalidatePath(`/dashboard/buildings/${existing.buildingId}`);
    redirect(`/dashboard/buildings/${existing.buildingId}?saved=1`);
  }
  redirect("/dashboard?saved=updated");
}

export async function setStatus(id: string, status: "draft" | "active" | "rented" | "archived") {
  const { user: me } = await requireOwner();
  const row = await managedProperty(id, me.id);
  // A bed and breakfast is never "rented": its calendar shows which nights are taken.
  if (row.type === "bnb" && status === "rented") return;
  if (row.bedsTotal != null) {
    // Per-bed rooms: "Mark full" fills every bed; relisting a full room frees them all.
    const bedsTaken = status === "rented" ? row.bedsTotal
      : status === "active" && row.bedsTaken >= row.bedsTotal ? 0 : row.bedsTaken;
    await db.update(property).set({ bedsTaken, status: statusForBeds(status, { bedsTotal: row.bedsTotal, bedsTaken }), vacantFrom: null })
      .where(eq(property.id, id));
  } else {
    await db.update(property).set({ status, vacantFrom: null }).where(eq(property.id, id));
  }
  revalidatePath("/dashboard");
  revalidatePath(`/listings/${id}`);
}

/** Keeps a unit occupied but shows it to renters with the date it becomes free. A blank date hides it again. */
export async function postOccupied(id: string, date: string): Promise<FormState> {
  const { user: me } = await requireOwner();
  const row = await managedProperty(id, me.id);
  const problem = date ? vacantFromProblem(date) : null;
  if (problem) return { error: problem };
  if (row.type === "bnb") return { error: "Bed and breakfast units use the booking calendar instead." };
  if (row.bedsTotal != null && row.bedsTaken < row.bedsTotal) return { error: "This room still has free beds, so publish it as usual." };
  await db.update(property).set(date ? { status: "rented", vacantFrom: date } : { vacantFrom: null }).where(eq(property.id, id));
  revalidatePath("/dashboard");
  revalidatePath(`/listings/${id}`);
}

/** One bed more (+1) or less (-1) taken in a per-bed room. Publishes or hides the room as it fills up or frees up. */
export async function adjustBeds(id: string, delta: 1 | -1) {
  const { user: me } = await requireOwner();
  const row = await managedProperty(id, me.id);
  if (row.bedsTotal == null) return;
  const bedsTaken = Math.min(row.bedsTotal, Math.max(0, row.bedsTaken + delta));
  await db.update(property).set({ bedsTaken, status: statusForBeds(row.status, { bedsTotal: row.bedsTotal, bedsTaken }), ...(bedsTaken < row.bedsTotal ? { vacantFrom: null } : {}) })
    .where(eq(property.id, id));
  revalidatePath("/dashboard");
  revalidatePath(`/listings/${id}`);
  if (row.buildingId) revalidatePath(`/dashboard/buildings/${row.buildingId}`);
}

export async function deleteProperty(id: string): Promise<FormState> {
  const { user: me } = await requireOwner();
  const row = await managedProperty(id, me.id);
  if (row.ownerId !== me.id) return { error: "Only the owner can delete this property." };
  if (await openStays({ propertyId: id })) return { error: "Guests have confirmed bookings here. Cancel those bookings first." };
  const tenantPhotos = (await Promise.all([issuePhotoUrls({ propertyId: id }), inspectionPhotoUrls({ propertyId: id })])).flat();
  await db.delete(property).where(eq(property.id, id));
  await Promise.all([...row.photos.map((p) => p.url), ...tenantPhotos].map(removeFile));
  revalidatePath("/dashboard");
}

export async function deletePhotos(propertyId: string, photoIds: string[]) {
  const { user: me } = await requireOwner();
  await managedProperty(propertyId, me.id);
  const rows = await db
    .delete(propertyPhoto)
    .where(and(eq(propertyPhoto.propertyId, propertyId), inArray(propertyPhoto.id, photoIds)))
    .returning();
  await Promise.all(rows.map((p) => removeFile(p.url)));
  revalidatePath(`/dashboard/properties/${propertyId}/edit`);
}

export async function becomeOwner() {
  const session = await requireUser("/owners");
  await db.update(user).set({ role: "owner" }).where(eq(user.id, session.user.id));
  // Refresh the cached session so the new role shows up immediately.
  await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
  redirect("/dashboard");
}

/** The owner's mobile number, shown on their listings so renters can call. */
export async function savePhone(formData: FormData) {
  const session = await requireOwner();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!/^[0-9+()\s-]{7,20}$/.test(phone)) return;
  await db.update(user).set({ phone }).where(eq(user.id, session.user.id));
  await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
  revalidatePath("/dashboard");
}

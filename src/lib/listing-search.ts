import { and, asc, count, desc, eq, gte, ilike, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { building, buildingPhoto, property, propertyPhoto } from "@/db/schema";
import { PROPERTY_TYPES } from "@/lib/ph";
import { MAX_SAVED } from "@/lib/saved";
import { publicListing } from "@/lib/visibility";

export const PAGE_SIZE = 12;

const KEYS = ["city", "type", "min", "max", "beds", "for", "sort", "saved"] as const;
export type Search = Partial<Record<(typeof KEYS)[number], string>>;

/** Keeps only the filters we know, as text. The input comes from the address bar or the browser. */
export const cleanSearch = (raw: Record<string, unknown>): Search =>
  Object.fromEntries(KEYS.flatMap((k) => (typeof raw[k] === "string" && raw[k] ? [[k, raw[k].slice(0, 100)]] : [])));

export const pageNumber = (v: unknown) => {
  const n = Math.floor(Number(v));
  return n >= 1 && n <= 10_000 ? n : 1;
};

const num = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : undefined);

/** One page of the public listings that match, and how many there are in all. `saved` are the ids the visitor hearted. */
export async function searchListings(sp: Search, page: number, saved: string[]) {
  const where: SQL[] = [publicListing()];
  const q = sp.city?.trim();
  if (q) {
    const like = `%${q.replace(/[%_]/g, "")}%`;
    where.push(or(ilike(property.city, like), ilike(property.barangay, like), ilike(property.province, like), ilike(property.title, like))!);
  }
  if (sp.type && PROPERTY_TYPES.some(([v]) => v === sp.type)) where.push(eq(property.type, sp.type as typeof property.type.enumValues[number]));
  // Prices are per night when browsing bed and breakfasts, per month otherwise. The two are never compared.
  const nightly = sp.type === "bnb";
  const price = nightly ? property.nightlyRatePhp : property.monthlyRentPhp;
  if (num(sp.min) !== undefined) where.push(gte(price, num(sp.min)!));
  if (num(sp.max) !== undefined) where.push(lte(price, num(sp.max)!));
  if (!nightly && (num(sp.min) !== undefined || num(sp.max) !== undefined)) where.push(ne(property.type, "bnb"));
  if (num(sp.beds) !== undefined) where.push(gte(property.bedrooms, num(sp.beds)!));
  // "For women" / "For men": places that accept them (their own policy, or mixed / not specified).
  if (sp.for === "male" || sp.for === "female") {
    const g = sp.for;
    where.push(sql`(${property.type} in ('commercial', 'bnb') or coalesce(${property.genderPolicy}, (select ${building.genderPolicy} from ${building} where ${building.id} = ${property.buildingId}), 'any') in ('any', ${g}))`);
  }
  // Saved places come in one go, so taking a heart off while scrolling can't make the next page skip one.
  const all = sp.saved === "1";
  if (all) where.push(inArray(property.id, saved));
  const filter = and(...where);
  const dir = sp.sort === "price_asc" ? asc : sp.sort === "price_desc" ? desc : null;
  // By price: monthly rentals first, then bed and breakfasts, each by its own price.
  const isStay = sql`${property.type} = 'bnb'`;
  const sort = dir ? [isStay, dir(sql`case when ${isStay} then ${property.nightlyRatePhp} else ${property.monthlyRentPhp} end`)] : [desc(property.createdAt)];
  sort.push(asc(property.id)); // places posted at the same moment keep their order from page to page

  const size = all ? MAX_SAVED : PAGE_SIZE;

  const [rows, [{ total }]] = await Promise.all([
    db.query.property.findMany({
      where: filter,
      orderBy: sort,
      limit: size,
      offset: (page - 1) * size,
      with: {
        photos: { orderBy: asc(propertyPhoto.position), limit: 1, columns: { url: true } },
        building: { columns: { name: true, genderPolicy: true }, with: { photos: { orderBy: asc(buildingPhoto.position), limit: 1, columns: { url: true } } } },
      },
    }),
    db.select({ total: count() }).from(property).where(filter),
  ]);
  return { rows, total, pages: Math.max(1, Math.ceil(total / size)) };
}

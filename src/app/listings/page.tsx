import Link from "next/link";
import { and, asc, count, desc, eq, gte, ilike, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { building, buildingPhoto, property, propertyPhoto } from "@/db/schema";
import { publicListing } from "@/lib/visibility";
import PropertyCard from "@/components/PropertyCard";
import { PROPERTY_TYPES } from "@/lib/ph";

export const metadata = { title: "Browse rentals · Oopa" };

const PAGE_SIZE = 12;

type Search = { city?: string; type?: string; min?: string; max?: string; beds?: string; for?: string; sort?: string; page?: string };

const num = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : undefined);

export default async function ListingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const page = Math.max(1, num(sp.page) ?? 1);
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
  const filter = and(...where);
  const dir = sp.sort === "price_asc" ? asc : sp.sort === "price_desc" ? desc : null;
  // By price: monthly rentals first, then bed and breakfasts, each by its own price.
  const isStay = sql`${property.type} = 'bnb'`;
  const sort = dir ? [isStay, dir(sql`case when ${isStay} then ${property.nightlyRatePhp} else ${property.monthlyRentPhp} end`)] : [desc(property.createdAt)];

  const [rows, [{ total }]] = await Promise.all([
    db.query.property.findMany({
      where: filter,
      orderBy: sort,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
      with: {
        photos: { orderBy: asc(propertyPhoto.position), limit: 1, columns: { url: true } },
        building: { columns: { name: true, genderPolicy: true }, with: { photos: { orderBy: asc(buildingPhoto.position), limit: 1, columns: { url: true } } } },
      },
    }),
    db.select({ total: count() }).from(property).where(filter),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (n: number) => {
    const params = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    params.set("page", String(n));
    return `/listings?${params}`;
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="page-title">Rentals{q ? ` in ${q}` : " across the Philippines"}</h1>

      <form className="mt-6 grid gap-3 card p-4 sm:grid-cols-3 lg:grid-cols-[2fr_1.2fr_1fr_1fr_1.4fr_1.1fr_1.3fr]">
        <input className="input" name="city" aria-label="City, barangay or area" defaultValue={sp.city} placeholder="City, barangay or area" />
        <select className="input" name="type" aria-label="Type" defaultValue={sp.type ?? ""}>
          <option value="">Any type</option>
          {PROPERTY_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input className="input" name="min" aria-label="Lowest price" type="number" min={0} defaultValue={sp.min} placeholder={nightly ? "Min ₱/night" : "Min ₱"} />
        <input className="input" name="max" aria-label="Highest price" type="number" min={0} defaultValue={sp.max} placeholder={nightly ? "Max ₱/night" : "Max ₱"} />
        <select className="input" name="beds" aria-label="Bedrooms" defaultValue={sp.beds ?? ""}>
          <option value="">Any bedrooms</option>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}+ BR</option>)}
        </select>
        <select className="input" name="for" aria-label="Who it is for" defaultValue={sp.for ?? ""}>
          <option value="">Anyone</option>
          <option value="female">For women</option>
          <option value="male">For men</option>
        </select>
        <select className="input" name="sort" aria-label="Sort by" defaultValue={sp.sort ?? "newest"}>
          <option value="newest">Newest</option>
          <option value="price_asc">Lowest price</option>
          <option value="price_desc">Highest price</option>
        </select>
        <div className="flex gap-2 sm:col-span-3 lg:col-span-7">
          <button className="btn">Search</button>
          <Link href="/listings" className="btn-outline">Clear</Link>
        </div>
      </form>

      <p className="mt-8 text-slate-600">{total} {total === 1 ? "place" : "places"} found</p>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-12 text-center text-slate-600">
          No rentals match your search yet. Try a nearby city or a wider price range.
        </div>
      ) : (
        <div className="mt-6 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((p) => <PropertyCard key={p.id} p={p} />)}
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-10 flex items-center justify-center gap-4 text-sm">
          {page > 1 && <Link className="btn-outline" href={pageHref(page - 1)}>← Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link className="btn-outline" href={pageHref(page + 1)}>Next →</Link>}
        </nav>
      )}
    </main>
  );
}

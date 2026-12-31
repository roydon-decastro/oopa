import Link from "next/link";
import Heart from "@/components/Heart";
import ListingFeed from "@/components/ListingFeed";
import PropertyCard from "@/components/PropertyCard";
import { cleanSearch, pageNumber, searchListings, type Search } from "@/lib/listing-search";
import { PROPERTY_TYPES } from "@/lib/ph";
import { savedIds } from "@/lib/saved";

export const metadata = { title: "Browse rentals · Athom" };

const href = (sp: Search, page = 1) => {
  const params = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size ? `/listings?${params}` : "/listings";
};

export default async function ListingsPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const raw = await searchParams;
  const sp = cleanSearch(raw);
  const page = pageNumber(raw.page);
  const saved = await savedIds();
  const { rows, total, pages } = await searchListings(sp, page, saved);
  const q = sp.city?.trim();
  const nightly = sp.type === "bnb";

  return (
    <main className="mx-auto max-w-7xl px-4 py-10">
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
        {sp.saved && <input type="hidden" name="saved" value="1" />}
        <div className="flex gap-2 sm:col-span-3 lg:col-span-7">
          <button className="btn">Search</button>
          <Link href="/listings" className="btn-outline">Clear</Link>
        </div>
      </form>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-slate-600">{total} {sp.saved ? "saved " : ""}{total === 1 ? "place" : "places"} found</p>
        <Link href={href({ ...sp, saved: sp.saved ? undefined : "1" })} className={`${sp.saved ? "btn" : "btn-outline"} gap-2`}>
          <Heart filled={!!sp.saved} className="size-4" />
          {sp.saved ? "Show all places" : "Saved places"}
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-12 text-center text-slate-600">
          {sp.saved && saved.length === 0
            ? "You haven\u2019t saved any places yet. Tap the heart on a place to keep it here."
            : sp.saved ? "None of your saved places match this search, or they\u2019re no longer listed."
            : "No rentals match your search yet. Try a nearby city or a wider price range."}
        </div>
      ) : (
        <>
          {page > 1 && <Link className="btn-outline mt-6" href={href(sp, page - 1)}>Previous places</Link>}
          <ListingFeed key={`${href(sp, page)} ${total}`} feedKey={`${href(sp, page)} ${total}`} search={sp} page={page} pages={pages} nextHref={href(sp, page + 1)}
            first={rows.map((p) => ({ id: p.id, card: <PropertyCard p={p} saved={saved.includes(p.id)} /> }))} />
        </>
      )}
    </main>
  );
}

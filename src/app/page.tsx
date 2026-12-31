import Link from "next/link";
import { asc, count, desc } from "drizzle-orm";
import { db } from "@/db";
import { buildingPhoto, property, propertyPhoto } from "@/db/schema";
import { savedIds } from "@/lib/saved";
import { publicListing } from "@/lib/visibility";
import ArrowBadge from "@/components/ArrowBadge";
import BuildingElevation from "@/components/BuildingElevation";
import PropertyCard from "@/components/PropertyCard";

export const dynamic = "force-dynamic";

const cities = ["Makati", "Taguig", "Quezon City", "Pasig", "Manila", "Cebu City", "Davao City", "Baguio"];

async function latest() {
  if (!process.env.DATABASE_URL) return [];
  return db.query.property.findMany({
    where: publicListing(),
    orderBy: desc(property.createdAt),
    limit: 6,
    with: {
      photos: { orderBy: asc(propertyPhoto.position), limit: 1, columns: { url: true } },
      building: { columns: { name: true, genderPolicy: true }, with: { photos: { orderBy: asc(buildingPhoto.position), limit: 1, columns: { url: true } } } },
    },
  });
}

type PlaceType = (typeof property.type.enumValues)[number];

/** How many live listings there are of each type. */
async function offers() {
  if (!process.env.DATABASE_URL) return {};
  const rows = await db.select({ type: property.type, n: count() }).from(property).where(publicListing()).groupBy(property.type);
  return Object.fromEntries(rows.map((r) => [r.type, r.n])) as Partial<Record<PlaceType, number>>;
}

export default async function Home() {
  const [listings, live, saved] = await Promise.all([latest(), offers(), savedIds()]);
  return (
    <main className="px-3 pt-3 sm:px-4 sm:pt-4">
      <div className="mx-auto max-w-[84rem]">
        {/* The headline sits between the sky and the house, so the roof covers a corner of it on wide screens. */}
        <section className="relative isolate flex min-h-[21rem] flex-col justify-between overflow-hidden rounded-[2rem] bg-linear-to-b from-[#a3b5cc] to-[#e2dcdf] p-4 pt-5 sm:min-h-[38rem] sm:p-9 lg:aspect-[1.86] lg:max-h-[calc(100vh-7rem)] lg:min-h-[36rem]">
          <h1 className="px-1 text-[1.75rem] leading-[1.1] font-medium tracking-[-0.025em] sm:px-0 sm:text-6xl sm:leading-[1.06] xl:text-[4.25rem]">
            Find your next home<br className="hidden sm:block" /> in the Philippines
          </h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/house.webp" alt="" width={2400} height={1240} fetchPriority="high"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[74%] w-full object-cover object-[45%_100%] sm:h-[80%] lg:h-[88%]" />
          <form action="/listings" className="relative flex w-full max-w-xl items-center gap-2 rounded-full bg-white p-1.5 pl-5 sm:pl-6">
            <input name="city" aria-label="City or area" placeholder="City or barangay" className="min-w-0 flex-1 bg-transparent py-2 placeholder:text-slate-500 focus:outline-none" />
            <button className="btn shrink-0 px-6 py-2.5 sm:px-8">Search</button>
          </form>
        </section>

        <ul aria-label="Popular cities" className="mt-4 flex flex-wrap gap-2 sm:px-5">
          {cities.map((c) => (
            <li key={c}><Link href={`/listings?city=${encodeURIComponent(c)}`} className="pill px-4 py-1.5 text-sm hover:border-slate-900">{c}</Link></li>
          ))}
        </ul>

        <section className="pt-14 sm:px-5 sm:pt-24">
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <h2 className="display-title">Browse by type</h2>
            <div className="max-w-lg">
              <p className="text-xl leading-snug font-medium">Apartments, condos, houses, rooms and bedspaces across the country.</p>
              <p className="mt-3 leading-relaxed text-slate-600">See the rent, advance, deposit and how electricity and water are charged before you apply.</p>
              <Link href="/listings" className="btn mt-6 px-8 py-3">View all</Link>
            </div>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-12 sm:gap-4 lg:grid-cols-4">
            <TypeCard type="apartment" title="Rent an apartment" text="Studios to family units, in small buildings and towers." image="/images/living-room.webp" n={live.apartment} />
            <TypeCard type="condo" title="Rent a condo" n={live.condo} />
            <TypeCard type="house" title="Rent a house" n={live.house} />
            <TypeCard type="bedspace" title="Dorms and bedspaces" n={live.bedspace} />
            <TypeCard type="commercial" title="Shops and offices" n={live.commercial} />
            <TypeCard type="bnb" title="Stay a few nights" text="Bed and breakfasts you book by the night." image="/images/bedroom.webp" n={live.bnb} />
          </div>
        </section>

        {listings.length > 0 && (
          <section className="pt-14 sm:px-5 sm:pt-28">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="display-title">Newly listed</h2>
              <Link href="/listings" className="btn-outline px-6 py-2.5">View all rentals</Link>
            </div>
            <div className="mt-6 grid gap-4 sm:mt-10 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((p) => <PropertyCard key={p.id} p={p} saved={saved.includes(p.id)} />)}
            </div>
          </section>
        )}

        <section className="pt-14 sm:px-5 sm:pt-28">
          <h2 className="display-title">How renting works here</h2>
          <ol className="mt-6 grid gap-3 sm:mt-10 sm:gap-4 md:grid-cols-3">
            {[
              ["Search", "Filter by city, budget, type and bedrooms. Every listing shows the full move-in cost."],
              ["Talk to the owner", "Call or email them, visit the place, and agree on the terms. No fees."],
              ["Apply online", "Fill in the lease application from the owner\u2019s link, then follow it in one place until they decide."],
            ].map(([t, d], i) => (
              <li key={t} className="card flex flex-col p-5 sm:p-7 md:min-h-64">
                <span className="flex size-12 items-center justify-center rounded-full bg-sage text-lg font-semibold" aria-hidden>{i + 1}</span>
                <h3 className="section-title mt-auto pt-4 sm:pt-8">{t}</h3>
                <p className="mt-2 leading-relaxed text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-14 grid sm:mt-28 items-end gap-10 overflow-hidden rounded-[2rem] bg-sage px-6 pt-10 sm:px-12 lg:grid-cols-2 lg:pt-14">
          <div className="lg:pb-16">
            <h2 className="display-title">Own a property or an apartment building?</h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed">
              List for free, receive applications, track occupancy floor by floor, and bill electricity and water from sub-meter readings.
            </p>
            <Link href="/owners" className="btn mt-8 px-8 py-3">For property owners</Link>
          </div>
          <BuildingElevation className="h-auto w-full" />
        </section>
      </div>
    </main>
  );
}

function TypeCard({ type, title, text, image, n = 0 }: { type: PlaceType; title: string; text?: string; image?: string; n?: number }) {
  return (
    <Link href={`/listings?type=${type}`} className={`group relative isolate flex flex-col overflow-hidden rounded-2xl bg-white p-4 sm:min-h-64 sm:p-6 ${image ? "col-span-2 min-h-44 lg:min-h-80" : "min-h-34"}`}>
      {image && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover object-[50%_80%]" />
          <span className="absolute inset-0 -z-10 bg-linear-to-b from-white/60 via-white/15 via-50% to-transparent" />
        </>
      )}
      <span className={image ? "flex flex-wrap items-start justify-between gap-2 sm:gap-3" : "block"}>
        <span className="block max-w-xs">
          <span className="section-title block text-lg group-hover:underline sm:text-2xl">{title}</span>
          {text && <span className="mt-1 block max-w-60 text-sm leading-snug sm:mt-1.5 sm:max-w-none sm:text-base">{text}</span>}
        </span>
        <span className={`pill ${image ? "" : "mt-2 sm:mt-4"}`}>{n} {n === 1 ? "offer" : "offers"}</span>
      </span>
      <ArrowBadge className="absolute right-4 bottom-4 max-sm:size-9 sm:right-6 sm:bottom-6" />
    </Link>
  );
}

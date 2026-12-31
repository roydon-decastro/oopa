import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { buildingPhoto, property, propertyPhoto } from "@/db/schema";
import { publicListing } from "@/lib/visibility";
import BuildingElevation from "@/components/BuildingElevation";
import CapizWindow from "@/components/CapizWindow";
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

export default async function Home() {
  const listings = await latest();
  return (
    <main>
      <section className="grid items-center gap-x-16 gap-y-12 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:pl-[max(1rem,calc((100vw-72rem)/2+1rem))]">
        <div className="px-4 pt-14 lg:py-16 lg:pr-0 lg:pl-0">
          <h1 className="font-display text-[2.75rem] leading-[1.08] font-light tracking-[-0.025em] sm:text-6xl">Find your next home in the Philippines</h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate-600">
            Apartments, condos, houses, rooms and bedspaces. See the rent, advance, deposit and how electricity and water are charged before you apply.
          </p>
          <form action="/listings" className="mt-9 flex max-w-lg gap-2">
            <input name="city" aria-label="City or area" placeholder="City, barangay or building name" className="input min-w-0 flex-1 px-4 py-3" />
            <button className="btn shrink-0 px-5 sm:px-7">Search</button>
          </form>
          <ul aria-label="Popular cities" className="mt-6 flex max-w-lg flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem]">
            {cities.map((c) => (
              <li key={c}>
                <Link href={`/listings?city=${encodeURIComponent(c)}`} className="text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-emerald-700">{c}</Link>
              </li>
            ))}
          </ul>
        </div>
        <CapizWindow className="block h-auto w-full lg:h-[min(42rem,calc(100vh-5rem))] lg:min-h-[34rem]" />
      </section>

      <div className="mx-auto max-w-6xl px-4">
        {listings.length > 0 && (
          <section className="pt-24">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="font-display text-4xl font-light tracking-[-0.015em]">Newly listed</h2>
              <Link href="/listings" className="text-emerald-700 underline underline-offset-4 hover:text-emerald-900">See all rentals</Link>
            </div>
            <div className="mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((p) => <PropertyCard key={p.id} p={p} />)}
            </div>
          </section>
        )}

        <section className="pt-28">
          <h2 className="font-display text-4xl font-light tracking-[-0.015em]">How renting works here</h2>
          <ol className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-3">
            {[
              ["Search", "Filter by city, budget, type and bedrooms. Every listing shows the full move-in cost."],
              ["Talk to the owner", "Call or email them, visit the place, and agree on the terms. No fees."],
              ["Apply online", "Fill in the lease application from the owner\u2019s link, then follow it in one place until they decide."],
            ].map(([t, d], i) => (
              <li key={t} className="border-t-2 border-amber-300 pt-5">
                <span className="font-display text-5xl font-light text-slate-400" aria-hidden>{i + 1}</span>
                <h3 className="subsection-title mt-4">{t}</h3>
                <p className="mt-2 leading-relaxed text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="mt-28 bg-emerald-900 text-white">
        <div className="mx-auto grid max-w-6xl items-end gap-12 px-4 pt-16 lg:grid-cols-2">
          <div className="lg:pb-20">
            <h2 className="font-display text-4xl leading-tight font-light tracking-[-0.015em]">Own a property or an apartment building?</h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-emerald-100">
              List for free, receive applications, track occupancy floor by floor, and bill electricity and water from sub-meter readings.
            </p>
            <Link href="/owners" className="mt-8 inline-block rounded-md bg-white px-6 py-3 font-medium text-emerald-900 transition-colors hover:bg-emerald-100">For property owners</Link>
          </div>
          <BuildingElevation className="h-auto w-full" />
        </div>
      </section>
    </main>
  );
}

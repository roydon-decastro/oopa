import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { db } from "@/db";
import { application, buildingPhoto, property, propertyPhoto } from "@/db/schema";
import { isPosted, isPublicListing, opensOn } from "@/lib/visibility";
import { isAdmin } from "@/lib/admin";
import { GENDER_LABEL, bedsLeft, effectiveRules } from "@/lib/dorm";
import { canManage } from "@/lib/manage";
import { savedIds } from "@/lib/saved";
import { getSession } from "@/lib/session";
import { formatPHP, priceLabel } from "@/lib/format";
import { takenDates } from "@/lib/booking";
import { cancellationSummary, clock, isBnb, nightsLabel, shortDate, stayTermsOf, todayPH } from "@/lib/stay";
import BookingWidget from "@/components/BookingWidget";
import SaveButton from "@/components/SaveButton";
import SceneArt from "@/components/SceneArt";
import { FURNISHING, PROPERTY_TYPES } from "@/lib/ph";
import { isCommercial } from "@/lib/units";
import { describeTerms, effectiveTerms } from "@/lib/utilities";

const typeLabel = Object.fromEntries(PROPERTY_TYPES) as Record<string, string>;
const furnishingLabel = Object.fromEntries(FURNISHING) as Record<string, string>;
const isUuid = (s: string) => /^[0-9a-f-]{36}$/.test(s);

async function load(id: string) {
  if (!isUuid(id)) return null;
  return db.query.property.findFirst({
    where: eq(property.id, id),
    with: {
      photos: { orderBy: asc(propertyPhoto.position) },
      owner: { columns: { name: true, createdAt: true, phone: true, email: true } },
      building: { with: { photos: { orderBy: asc(buildingPhoto.position) } } },
    },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await load((await params).id);
  if (!p || !isPublicListing(p)) return { title: "Listing not found · Athom" };
  return {
    title: `${p.title} · ${priceLabel(p)} · Athom`,
    description: p.description.slice(0, 160),
    openGraph: { images: [...p.photos, ...(p.building?.photos ?? [])].slice(0, 1).map((x) => x.url) },
  };
}

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [p, session, saved] = await Promise.all([load(id), getSession(), savedIds()]);
  const isOwner = !!p && !!session && await canManage(session.user.id, p.id);
  const admin = isAdmin(session?.user.email);
  if (!p || (!isPublicListing(p) && !isOwner && !admin)) notFound();

  const myApp = session
    ? await db.query.application.findFirst({
        where: and(eq(application.propertyId, p.id), eq(application.renterId, session.user.id)),
      })
    : null;

  // Units show their own photos first, then the building's; amenities combine both.
  const photos = [...p.photos, ...(p.building?.photos ?? [])];
  const amenities = [...new Set([...(p.building?.amenities ?? []), ...p.amenities])];
  const moveInCost = p.monthlyRentPhp * (p.advanceMonths + p.depositMonths);
  const perBed = p.bedsTotal != null;
  const free = bedsLeft(p);
  const opens = opensOn(p);
  // Occupied but posted ahead: a full room has one bed opening up.
  const opening = isPosted(p) && !free;
  const commercial = isCommercial(p);
  const bnb = isBnb(p);
  const stay = stayTermsOf(p);
  const taken = bnb ? await takenDates(p.id) : [];
  const room = !!p.building?.isDormitory && !commercial && !bnb;
  // Dorm rules (who can stay, curfew) are for the rooms, not for shops in the same building.
  const rules = bnb ? { genderPolicy: null, curfew: null, houseRules: stay.houseRules || null } : effectiveRules(p, commercial ? null : p.building);
  const facts: [string, string][] = [
    ...(p.building ? [[room ? "Room" : "Unit", `${p.unitLabel} · Floor ${p.floor}`] as [string, string]] : []),
    ["Type", typeLabel[p.type]],
    ...(perBed
      ? [["Beds", opening ? `${p.bedsTotal} in the room, 1 opening up` : `${free} of ${p.bedsTotal} free`] as [string, string]]
      : commercial ? [] : [["Bedrooms", p.bedrooms === 0 ? "Studio" : String(p.bedrooms)] as [string, string]]),
    ...(rules.genderPolicy ? [["For", GENDER_LABEL[rules.genderPolicy]] as [string, string]] : []),
    ...(rules.curfew ? [["Curfew", rules.curfew] as [string, string]] : []),
    ["Bathrooms", String(p.bathrooms)],
    ...(p.floorAreaSqm ? [["Floor area", `${p.floorAreaSqm} sqm`] as [string, string]] : []),
    ...(p.furnishing ? [["Furnishing", furnishingLabel[p.furnishing]] as [string, string]] : []),
    ["Pets", p.petsAllowed ? "Allowed" : "Not allowed"],
    ...(bnb ? [] : ["electricity", "water"] as const).flatMap((u) => {
      const d = describeTerms(effectiveTerms(p, p.building, u), u);
      return d ? [[u === "electricity" ? "Electricity" : "Water", d] as [string, string]] : [];
    }),
    ...(bnb ? [
      ["Check-in", `From ${clock(stay.checkInTime)}`], ["Check-out", `By ${clock(stay.checkOutTime)}`],
      ["Guests", `Up to ${stay.maxGuests}`], ["Breakfast", stay.breakfast ? "Included" : "Not included"],
      ["Minimum stay", nightsLabel(stay.minNights)],
    ] as [string, string][] : [["Minimum lease", `${p.minLeaseMonths} months`] as [string, string]]),
    ["Available", opens ? `From ${shortDate(opens)}` : "Now"],
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <Link href="/listings" className="text-sm text-slate-500 hover:text-emerald-700">← All rentals</Link>
      {p.removedAt ? (
        <p className="mt-4 rounded-md bg-red-50 px-4 py-2 text-sm text-red-800">
          This listing was taken down by Athom and is hidden from renters.{p.removedReason ? ` Reason: ${p.removedReason}` : ""}
        </p>
      ) : !isPublicListing(p) && (
        <p className="mt-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {isOwner ? "Only you can see this listing because it isn\u2019t published." : "This listing isn\u2019t published, so renters can\u2019t see it."}
        </p>
      )}

      {photos.length <= 1 ? (
        <div className="mt-4 aspect-[16/9] max-h-[480px] w-full overflow-hidden rounded-[2rem] bg-slate-100">
          {photos[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photos[0].url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="relative h-full">
              <SceneArt seed={p.id} type={p.type} wide />
              <span className="absolute right-4 bottom-4 rounded-full bg-white/90 px-2.5 py-1 text-sm text-slate-700">No photos yet</span>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 grid max-h-[480px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-[2rem]">
          {photos.slice(0, 5).map((ph, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={ph.id} src={ph.url} alt=""
              className={`h-full w-full object-cover ${i === 0 ? `col-span-4 row-span-2 sm:row-span-2 ${photos.length === 2 ? "sm:col-span-3" : "sm:col-span-2"}` : "hidden sm:block"}`} />
          ))}
        </div>
      )}

      <div className="mt-10 grid gap-12 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <h1 className="page-title min-w-0 break-words">{p.title}</h1>
            {isPublicListing(p) && <SaveButton id={p.id} title={p.title} saved={saved.includes(p.id)} />}
          </div>
          <p className="mt-1 text-slate-600">{[p.street, p.barangay, p.city, p.province].filter(Boolean).join(", ")}</p>
          {p.building && (
            <Link href={`/buildings/${p.building.id}`} className="mt-2 inline-block text-sm text-emerald-700 underline">
              See all available {p.building.isDormitory ? "rooms" : "units"} in {p.building.name}
            </Link>
          )}

          <dl className="card mt-8 grid grid-cols-2 gap-x-6 gap-y-5 p-6 sm:grid-cols-4">
            {facts.map(([k, v]) => (
              <div key={k} className={k === "Electricity" || k === "Water" ? "col-span-2" : ""}>
                <dt className="text-sm text-slate-500">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          {p.description && (
            <section className="mt-10">
              <h2 className="section-title">{p.building ? `About this ${room ? "room" : "unit"}` : "About this place"}</h2>
              <p className="mt-2 max-w-2xl whitespace-pre-line leading-relaxed text-slate-700">{p.description}</p>
            </section>
          )}
          {p.building?.description && (
            <section className="mt-10">
              <h2 className="section-title">About {p.building.name}</h2>
              <p className="mt-2 max-w-2xl whitespace-pre-line leading-relaxed text-slate-700">{p.building.description}</p>
            </section>
          )}

          {rules.houseRules && (
            <section className="mt-10">
              <h2 className="section-title">House rules</h2>
              <p className="mt-2 max-w-2xl whitespace-pre-line leading-relaxed text-slate-700">{rules.houseRules}</p>
            </section>
          )}

          {amenities.length > 0 && (
            <section className="mt-10">
              <h2 className="section-title">Amenities</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {amenities.map((a) => <li key={a} className="pill px-4 py-1.5 text-sm">{a}</li>)}
              </ul>
            </section>
          )}

          {bnb && (
            <section className="mt-10">
              <h2 className="section-title">Cancellation</h2>
              <p className="mt-2 text-slate-700">{cancellationSummary(stay)}</p>
            </section>
          )}
          <p className="mt-8 text-sm text-slate-500">
            Listed by {p.owner.name} · on Athom since {p.owner.createdAt.getFullYear()}
          </p>
        </div>

        <aside className="h-fit card p-6 lg:sticky lg:top-6">
          {bnb ? (
            <>
              <p className="mb-4 text-4xl font-semibold">
                {formatPHP(p.nightlyRatePhp ?? 0)}<span className="text-base font-normal text-slate-500">/night</span>
              </p>
              <BookingWidget propertyId={p.id} nightlyRatePhp={p.nightlyRatePhp ?? 0} terms={stay} taken={taken} today={todayPH()} availableFrom={p.availableFrom}
                canBook={!isOwner && isPublicListing(p)} signedIn={!!session} />
              <div className="mt-6 border-t border-slate-200 pt-4 text-sm">
                {isOwner ? (
                  <div className="space-y-2">
                    <Link href={`/dashboard/bookings?property=${p.id}`} className="btn w-full">Bookings and blocked dates</Link>
                    <Link href={`/dashboard/properties/${p.id}/edit`} className="btn-outline w-full">Edit this listing</Link>
                  </div>
                ) : session && isPublicListing(p) ? (
                  <p className="text-slate-600">
                    Questions? Contact {p.owner.name}:{" "}
                    {p.owner.phone ? <a className="text-emerald-700 underline" href={`tel:${p.owner.phone.replace(/[^\d+]/g, "")}`}>{p.owner.phone}</a>
                      : <a className="break-all text-emerald-700 underline" href={`mailto:${p.owner.email}`}>{p.owner.email}</a>}
                  </p>
                ) : <p className="text-slate-600">Log in to see the host&apos;s contact number.</p>}
              </div>
            </>
          ) : (
          <>
          <p className="text-4xl font-semibold">
            {formatPHP(p.monthlyRentPhp)}<span className="text-base font-normal text-slate-500">{perBed ? " per bed" : ""}/month</span>
          </p>
          {perBed && (
            <p className={`mt-1 text-sm font-medium ${free ? "text-emerald-700" : "text-slate-500"}`}>
              {free ? `${free} bed${free === 1 ? "" : "s"} available` : opening ? "1 bed opening up" : "All beds taken"}
            </p>
          )}
          {opens && <p className="mt-2 w-fit rounded-full bg-sky-100 px-3 py-1 text-sm font-medium text-sky-900">Available from {shortDate(opens)}</p>}
          <p className="mt-2 text-sm text-slate-600">
            {p.advanceMonths} month{p.advanceMonths === 1 ? "" : "s"} advance + {p.depositMonths} month{p.depositMonths === 1 ? "" : "s"} deposit
          </p>
          <p className="text-sm text-slate-600">Move-in cost: <strong>{formatPHP(moveInCost)}</strong></p>

          <div className="mt-6 border-t border-slate-200 pt-6">
            {isOwner ? (
              <Link href={`/dashboard/properties/${p.id}/edit`} className="btn w-full">Edit this listing</Link>
            ) : !session ? (
              <>
                <p className="mb-3 text-sm text-slate-600">Create a free account or log in to see the owner&apos;s contact number.</p>
                <Link href={`/signup?next=/listings/${p.id}`} className="btn w-full">Sign up to contact the owner</Link>
                <Link href={`/login?next=/listings/${p.id}`} className="mt-2 block text-center text-sm text-emerald-700 underline">I already have an account</Link>
              </>
            ) : myApp && myApp.status !== "withdrawn" ? (
              <div className="rounded-md bg-emerald-50 p-4 text-sm text-emerald-800">
                You sent your lease application on {myApp.createdAt.toLocaleDateString("en-PH", { dateStyle: "medium" })}.{" "}
                <Link href="/applications" className="underline">Track your application</Link>
              </div>
            ) : !isPublicListing(p) ? null : (
              <>
                <h2 className="subsection-title">Contact the owner</h2>
                <p className="mt-1 text-sm text-slate-600">{p.owner.name}</p>
                {p.owner.phone ? (
                  <a href={`tel:${p.owner.phone.replace(/[^\d+]/g, "")}`} className="btn mt-3 w-full">Call {p.owner.phone}</a>
                ) : (
                  <a href={`mailto:${p.owner.email}`} className="btn mt-3 w-full break-all">Email {p.owner.email}</a>
                )}
                <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
                  <li>Call the owner to ask questions and set a viewing.</li>
                  <li>Visit the place before paying anything.</li>
                  <li>If you both agree, the owner sends you a link to the lease application form.</li>
                </ol>
              </>
            )}
          </div>
          </>
          )}
        </aside>
      </div>
    </main>
  );
}

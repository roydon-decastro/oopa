import Link from "next/link";
import { and, asc, count, desc, eq, gte, isNotNull, isNull, ne, notExists, or } from "drizzle-orm";
import { db } from "@/db";
import { application, booking, building, buildingPhoto, inspection, issue, meterReading, moveOut, property, propertyPhoto, user as userTable } from "@/db/schema";
import { manages, managesBuilding } from "@/lib/manage";
import { requireOwner } from "@/lib/session";
import { savePhone } from "./actions";
import { priceLabel } from "@/lib/format";
import { isPosted } from "@/lib/visibility";
import { slotLabel, waitingFor } from "@/lib/inspection";
import { isBnb, shortDate, todayPH } from "@/lib/stay";
import { isCommercial } from "@/lib/units";
import { STATUS_LABEL } from "@/lib/ph";
import SceneArt from "@/components/SceneArt";
import ListingActions from "@/components/ListingActions";

export const metadata = { title: "My listings · Athom" };

const BANNERS: Record<string, string> = {
  published: "Your listing is live.",
  draft: "Saved as a draft. Publish it when you're ready.",
  updated: "Changes saved.",
  deleted: "Building deleted.",
  joined: "You're now a manager. The property is in your list below.",
  left: "You no longer manage that property.",
};

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  active: "bg-emerald-100 text-emerald-800",
  rented: "bg-blue-100 text-blue-800",
  archived: "bg-amber-100 text-amber-800",
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { user } = await requireOwner();
  const { saved } = await searchParams;
  const buildings = await db.query.building.findMany({
    where: managesBuilding(user.id),
    orderBy: desc(building.createdAt),
    with: {
      owner: { columns: { name: true } },
      photos: { orderBy: asc(buildingPhoto.position), limit: 1 },
      units: { columns: { status: true, type: true, bedsTotal: true, bedsTaken: true }, with: { applications: { columns: { status: true } } } },
    },
  });
  const listings = await db.query.property.findMany({
    where: and(manages(user.id), isNull(property.buildingId)),
    orderBy: desc(property.createdAt),
    with: { owner: { columns: { name: true } }, photos: { orderBy: asc(propertyPhoto.position), limit: 1 }, applications: { columns: { id: true } } },
  });

  const [{ requests }] = await db.select({ requests: count() }).from(booking).innerJoin(property, eq(property.id, booking.propertyId))
    .where(and(manages(user.id), eq(booking.status, "requested"), gte(booking.checkIn, todayPH()), ne(booking.guestId, user.id)));
  // One payment can settle several bills, so count payments, not bills.
  const payments = await db.selectDistinct({ unit: meterReading.propertyId, utility: meterReading.utility, paidAt: meterReading.paidAt }).from(meterReading)
    .innerJoin(property, eq(property.id, meterReading.propertyId))
    .where(and(manages(user.id), isNotNull(meterReading.paidAt), isNull(meterReading.confirmedAt), or(isNull(meterReading.paidById), ne(meterReading.paidById, user.id))));
  const issues = await db.select({ status: issue.status, urgent: issue.urgent }).from(issue).innerJoin(property, eq(property.id, issue.propertyId))
    .where(and(manages(user.id), ne(issue.status, "resolved"), ne(issue.renterId, user.id)));
  const newIssues = issues.filter((i) => i.status === "open").length;
  const urgentIssues = issues.filter((i) => i.urgent).length;

  // Renters who are leaving and whose move-out checklist hasn't been sent yet.
  const leaving = await db.select({ move: moveOut, title: property.title, renter: userTable.name }).from(moveOut)
    .innerJoin(application, eq(application.id, moveOut.applicationId)).innerJoin(property, eq(property.id, application.propertyId)).innerJoin(userTable, eq(userTable.id, application.renterId))
    .where(and(manages(user.id), eq(application.status, "approved"), ne(application.renterId, user.id), isNull(moveOut.cancelledAt), notExists(
      db.select({ id: inspection.id }).from(inspection).where(and(eq(inspection.applicationId, application.id), eq(inspection.kind, "move_out"), isNotNull(inspection.sentAt))),
    ))).orderBy(asc(moveOut.moveOutDate));

  // A manager can also be a renter, such as a caretaker who lives in the building.
  const [rents] = await db.select({ id: application.id }).from(application).where(eq(application.renterId, user.id)).limit(1);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">My listings</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/applications" className="btn-outline">Applications</Link>
          <Link href="/dashboard/issues" className="btn-outline">Issues{issues.length > 0 && ` (${issues.length})`}</Link>
          <Link href="/dashboard/contract-template" className="btn-outline">Contract template</Link>
          <Link href="/dashboard/buildings/new" className="btn-outline">+ Add a building</Link>
          <Link href="/dashboard/properties/new" className="btn">+ Add a property</Link>
        </div>
      </div>
      {!user.phone && (
        <form action={savePhone} className="mt-6 flex flex-wrap items-end gap-2 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block font-medium">Add your mobile number so renters can call you about your listings.</span>
            <input className="input" name="phone" type="tel" required placeholder="09XX XXX XXXX" />
          </label>
          <button className="btn shrink-0">Save number</button>
        </form>
      )}
      {rents && (
        <p className="mt-4 text-sm text-slate-600">
          The place you rent yourself: <Link href="/applications" className="text-emerald-700 underline">My applications</Link> · <Link href="/bills" className="text-emerald-700 underline">My bills</Link> · <Link href="/issues" className="text-emerald-700 underline">My issues</Link>
        </p>
      )}
      {saved && BANNERS[saved] && (
        <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{BANNERS[saved]}</p>
      )}

      {requests > 0 && (
        <p className="mt-6 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {requests} booking request{requests === 1 ? " needs" : "s need"} your answer. <Link href="/dashboard/bookings" className="font-medium underline">Review {requests === 1 ? "it" : "them"}</Link>
        </p>
      )}

      {payments.length > 0 && (
        <p className="mt-6 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {payments.length} utility bill payment{payments.length === 1 ? "" : "s"} to confirm. <Link href="/dashboard/bills" className="font-medium underline">Review {payments.length === 1 ? "it" : "them"}</Link>
        </p>
      )}

      {(newIssues > 0 || urgentIssues > 0) && (
        <p className={`mt-6 rounded-md px-4 py-3 text-sm ${urgentIssues ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`}>
          {newIssues > 0 ? `${newIssues} new issue${newIssues === 1 ? "" : "s"} from your renters` : `${urgentIssues} urgent issue${urgentIssues === 1 ? "" : "s"} not resolved yet`}
          {newIssues > 0 && urgentIssues > 0 && ` · ${urgentIssues} urgent`}. <Link href="/dashboard/issues" className="font-medium underline">See issues</Link>
        </p>
      )}

      {leaving.length > 0 && (
        <ul className="mt-6 space-y-1 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {leaving.map(({ move, title, renter }) => (
            <li key={move.id}>
              {renter} is moving out of {title} on {shortDate(move.moveOutDate)}. {move.agreedAt ? `Inspection: ${slotLabel(move)}. ` : ""}
              <Link href={`/applications/${move.applicationId}/move-out`} className="font-medium underline">{waitingFor(move) === "owner" ? "Answer about the inspection" : "View"}</Link>
            </li>
          ))}
        </ul>
      )}

      {buildings.length > 0 && (
        <section className="mt-8">
          <h2 className="section-title">Buildings</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {buildings.map((b) => {
              const rentable = b.units.filter((u) => u.status !== "archived");
              const shops = rentable.filter(isCommercial).length;
              const occupied = b.units.filter((u) => u.status === "rented").length;
              const stays = rentable.filter(isBnb).length;
              const vacant = b.units.filter((u) => u.status === "active" && !isBnb(u)).length;
              const pending = b.units.flatMap((u) => u.applications).filter((a) => a.status === "submitted").length;
              return (
                <Link key={b.id} href={`/dashboard/buildings/${b.id}`} className="flex gap-4 card p-4 hover:border-emerald-600">
                  <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {b.photos[0] ? <img src={b.photos[0].url} alt="" className="h-full w-full object-cover" /> : <SceneArt seed={b.id} type="apartment" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{b.name}</p>
                    <p className="text-sm text-slate-600">{b.city}, {b.province}</p>
                    {b.ownerId !== user.id && <p className="text-xs text-slate-500">You manage this for {b.owner.name}</p>}
                    <p className="mt-1 text-sm">
                      {b.isDormitory ? (() => {
                        const beds = rentable.reduce((n, u) => n + (u.bedsTotal ?? 0), 0);
                        const taken = rentable.reduce((n, u) => n + Math.min(u.bedsTaken, u.bedsTotal ?? 0), 0);
                        return <>{rentable.length - shops - stays} rooms{shops ? ` + ${shops} commercial` : ""}{stays ? ` + ${stays} B&B` : ""} · <span className="text-blue-800">{taken}/{beds} beds taken</span> · <span className="text-emerald-800">{beds - taken} free</span></>;
                      })() : <>{rentable.length} units{shops || stays ? ` (${[shops ? `${shops} commercial` : "", stays ? `${stays} B&B` : ""].filter(Boolean).join(", ")})` : ""} · <span className="text-blue-800">{occupied} occupied</span> · <span className="text-emerald-800">{vacant} vacant</span></>}
                    </p>
                    {pending > 0 && <p className="mt-1 text-xs font-medium text-amber-800">{pending} new application{pending > 1 ? "s" : ""}</p>}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {buildings.length > 0 && listings.length > 0 && <h2 className="mt-10 section-title">Other properties</h2>}
      {listings.length === 0 && buildings.length > 0 ? null : listings.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-lg font-medium">You haven&apos;t listed a property yet</p>
          <p className="mt-1 text-slate-600">Add a single house or condo, or a whole apartment building with many units.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/dashboard/properties/new" className="btn">Add a property</Link>
            <Link href="/dashboard/buildings/new" className="btn-outline">Add a building</Link>
          </div>
          <p className="mt-5 text-sm text-slate-600">New here? <Link href="/owners/guide" className="font-medium text-slate-900 underline underline-offset-4">Read the step-by-step guide</Link></p>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-slate-200 card">
          {listings.map((l) => (
            <li key={l.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <div className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:w-36">
                {l.photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.photos[0].url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <SceneArt seed={l.id} type={l.type} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[l.status]}`}>
                    {STATUS_LABEL[l.status]}
                  </span>
                  {l.removedAt && (
                    <Link href={`/dashboard/properties/${l.id}/edit`} className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800 hover:underline">
                      Taken down by Athom · see why
                    </Link>
                  )}
                  {isBnb(l) ? (
                    <Link href={`/dashboard/bookings?property=${l.id}`} className="text-xs text-slate-500 underline hover:text-emerald-700">Bookings</Link>
                  ) : (
                    <Link href={`/dashboard/applications?property=${l.id}`} className="text-xs text-slate-500 underline hover:text-emerald-700">
                      {l.applications.length} application{l.applications.length === 1 ? "" : "s"}
                    </Link>
                  )}
                </div>
                <Link href={`/listings/${l.id}`} className="mt-1 block truncate font-semibold hover:text-emerald-700">{l.title}</Link>
                {l.ownerId !== user.id && <p className="text-xs text-slate-500">You manage this for {l.owner.name}</p>}
                <p className="text-sm text-slate-600">
                  {isPosted(l) && <span className="font-medium text-sky-800">Listed, free from {shortDate(l.vacantFrom!)} · </span>}
                  {priceLabel(l)} · {[l.barangay, l.city, l.province].filter(Boolean).join(", ")}
                </p>
              </div>
              <ListingActions id={l.id} isOwner={l.ownerId === user.id} bnb={isBnb(l)} vacantFrom={l.vacantFrom} status={l.status} beds={l.bedsTotal != null ? { total: l.bedsTotal, taken: l.bedsTaken } : null} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

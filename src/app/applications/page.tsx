import SceneArt from "@/components/SceneArt";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { application, propertyPhoto } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { formatPHP } from "@/lib/format";
import { checklistPath, slotLabel, waitingFor } from "@/lib/inspection";
import { shortDate } from "@/lib/stay";
import { APP_STATUS } from "@/lib/status";
import WithdrawButton from "@/components/WithdrawButton";

export const metadata = { title: "My applications · Athom" };

const NEXT_STEP: Record<string, string> = {
  submitted: "The owner hasn't opened your application yet.",
  reviewing: "The owner is reviewing your application.",
  approved: "Approved! Arrange the advance and deposit payment with the owner. They'll send the contract of lease here for you to review.",
  rejected: "The owner chose another applicant. Keep browsing, there are more places.",
  withdrawn: "You withdrew this application.",
};

export default async function MyApplications({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { user } = await requireUser("/applications");
  const { sent } = await searchParams;
  const apps = await db.query.application.findMany({
    where: eq(application.renterId, user.id),
    orderBy: desc(application.createdAt),
    with: {
      lease: { columns: { id: true } },
      contract: { columns: { sentAt: true, reviewedAt: true } },
      inspections: { columns: { kind: true, sentAt: true, confirmedAt: true, renterNote: true } },
      moveOut: true,
      property: {
        columns: { id: true, title: true, type: true, monthlyRentPhp: true, city: true, province: true },
        with: { photos: { orderBy: asc(propertyPhoto.position), limit: 1 } },
      },
    },
  });

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="page-title">My applications</h1>
      {sent && <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Lease application sent. We&apos;ll show the owner&apos;s decision here.</p>}
      {apps.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-lg font-medium">No applications yet</p>
          <p className="mt-2 text-sm text-slate-600">Found a place you like? Call the owner, visit, and once you agree they&apos;ll send you a link to the lease application.</p>
          <Link href="/listings" className="btn mt-6">Browse rentals</Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {apps.map((a) => {
            const sent = (kind: "move_in" | "move_out") => a.inspections.find((i) => i.kind === kind && i.sentAt);
            const moveIn = sent("move_in"), moveOut = sent("move_out");
            const leaving = a.moveOut && !a.moveOut.cancelledAt ? a.moveOut : null;
            return (
            <li key={a.id} className="flex flex-col gap-4 card p-4 sm:flex-row">
              <Link href={`/listings/${a.property.id}`} className="aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:w-36">
                {a.property.photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.property.photos[0].url} alt="" className="h-full w-full object-cover" />
                ) : <SceneArt seed={a.property.id} type={a.property.type} />}
              </Link>
              <div className="flex-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${APP_STATUS[a.status].style}`}>{APP_STATUS[a.status].label}</span>
                <Link href={`/listings/${a.property.id}`} className="mt-1 block font-semibold hover:text-emerald-700">{a.property.title}</Link>
                <p className="text-sm text-slate-600">{formatPHP(a.property.monthlyRentPhp)}/mo · {a.property.city}, {a.property.province}</p>
                <p className="mt-2 text-sm text-slate-700">
                  {moveOut ? "The move-out inspection is done."
                    : leaving ? `Moving out on ${shortDate(leaving.moveOutDate)}. ${leaving.agreedAt ? `Inspection on ${slotLabel(leaving)}.` : waitingFor(leaving) === "renter" ? "The owner proposed another inspection time." : "Waiting for the owner to agree to the inspection time."}`
                    : moveIn ? (moveIn.confirmedAt ? "You're all moved in." : "Check the move-in checklist and confirm it.") : NEXT_STEP[a.status]}
                </p>
                <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
                  {a.contract?.sentAt && (
                    <Link href={`/applications/${a.id}/contract`} className="btn px-3 py-1.5 text-sm">
                      {a.contract.reviewedAt ? "View contract of lease" : "Review your contract of lease"}
                    </Link>
                  )}
                  {([["move_in", "Move-in checklist", moveIn], ["move_out", "Move-out checklist", moveOut]] as const).map(([kind, label, i]) => i && (
                    <Link key={kind} href={checklistPath(a.id, kind)} className={`${i.confirmedAt ? "btn-outline" : "btn"} px-3 py-1.5 text-sm`}>{i.confirmedAt ? label : `Check the ${label.toLowerCase()}`}</Link>
                  ))}
                  {a.status === "approved" && !moveOut && (
                    <Link href={`/applications/${a.id}/move-out`} className={`${leaving && waitingFor(leaving) === "renter" ? "btn" : "btn-outline"} px-3 py-1.5 text-sm`}>{leaving ? "View my move-out" : "Move out"}</Link>
                  )}
                  {a.status === "approved" && <Link href="/bills" className="btn-outline px-3 py-1.5 text-sm">Utility bills</Link>}
                  {a.status === "approved" && (
                    <Link href={`/issues/new?property=${a.property.id}`} className="btn-outline px-3 py-1.5 text-sm">Report an issue</Link>
                  )}
                </div>
                {a.lease && <Link href={`/applications/${a.id}/lease`} className="mt-1 block text-sm text-emerald-700 underline">View my lease application</Link>}
                <p className="mt-1 text-xs text-slate-500">Applied {a.createdAt.toLocaleDateString("en-PH", { dateStyle: "medium" })}</p>
              </div>
              {(a.status === "submitted" || a.status === "reviewing") && <WithdrawButton id={a.id} />}
            </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { AgreeButton, CancelMoveOut, MoveOutRequestForm, ProposeForm } from "@/components/MoveOutForms";
import { USUAL_NOTICE_DAYS, checklistPath, slotLabel, waitingFor } from "@/lib/inspection";
import { tenancyFor } from "@/lib/inspection-access";
import { requireUser } from "@/lib/session";
import { nightsBetween, shortDate, todayPH } from "@/lib/stay";

export const metadata = { title: "Moving out · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const SAVED: Record<string, string> = {
  sent: "Sent. We emailed the owner. Their answer about the inspection will show here.",
  changed: "Changes sent. We emailed the owner.",
  proposed: "Sent. We emailed the renter the time you proposed.",
};

export default async function MoveOutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  const { user } = await requireUser(`/applications/${id}/move-out`);
  const t = await tenancyFor(id, user.id);
  if (!t || (t.status !== "approved" && !t.moveOut)) notFound();
  const m = t.moveOut && !t.moveOut.cancelledAt ? t.moveOut : null;
  const done = t.move_out?.sentAt ?? null;
  const waiting = m && waitingFor(m);
  const other = t.isOwner ? t.renter : t.property.owner;
  const today = todayPH();
  // How much notice the renter gave when they first sent the request.
  const notice = m && nightsBetween(m.createdAt.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }), m.moveOutDate);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href={t.isOwner ? "/dashboard/applications" : "/applications"} className="text-sm text-slate-500 hover:text-emerald-700">← {t.isOwner ? "Applications" : "My applications"}</Link>
      <h1 className="mt-2 text-3xl font-bold">{t.isOwner ? `${t.renter.name}'s move-out` : "Moving out"}</h1>
      <p className="mt-1 text-slate-600">{t.property.title}</p>
      <p className="mt-1 text-sm text-slate-600">
        {t.isOwner ? "Renter:" : "Owner:"} {other.name} · {other.phone && <><a className="underline" href={`tel:${other.phone}`}>{other.phone}</a> · </>}
        <a className="underline" href={`mailto:${other.email}`}>{other.email}</a>
      </p>
      {saved && SAVED[saved] && <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{SAVED[saved]}</p>}

      {m && (
        <section className="mt-6 rounded-xl border border-slate-200 p-5">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-500">Move-out date</dt><dd className="text-lg font-semibold">{shortDate(m.moveOutDate)}</dd></div>
            <div><dt className="text-sm text-slate-500">Inspection</dt><dd className="text-lg font-semibold">{slotLabel(m)}</dd>
              {!done && <dd className={`text-sm ${m.agreedAt ? "text-emerald-800" : "text-amber-800"}`}>
                {m.agreedAt ? "✓ Agreed by both" : waiting === (t.isOwner ? "owner" : "renter") ? `${other.name} proposed this time` : `Waiting for ${other.name} to agree`}</dd>}
            </div>
          </dl>
          {t.isOwner && notice != null && notice < USUAL_NOTICE_DAYS && !done && (
            <p className="mt-4 text-sm text-amber-800">They gave {Math.max(0, notice)} day{notice === 1 ? "" : "s"}&apos; notice. Check what your contract says about leaving early.</p>
          )}
          {m.reason && <p className="mt-4 whitespace-pre-line break-words rounded-md bg-slate-50 p-3 text-sm"><strong>{t.isOwner ? t.renter.name : "You"}:</strong> {m.reason}</p>}
          {m.ownerNote && <p className="mt-4 whitespace-pre-line break-words rounded-md bg-slate-50 p-3 text-sm"><strong>{t.isOwner ? "You" : t.property.owner.name}:</strong> {m.ownerNote}</p>}
          {!done && waiting === (t.isOwner ? "owner" : "renter") && <div className="mt-5"><AgreeButton key={slotLabel(m)} id={id} slot={m} label={slotLabel(m)} /></div>}
        </section>
      )}

      {done ? (
        <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          The move-out inspection is done. <Link className="font-medium underline" href={checklistPath(id, "move_out")}>See the move-out checklist</Link>
          {t.isOwner && <> · <Link className="font-medium underline" href={`/dashboard/properties/${t.property.id}/edit`}>Update the listing</Link> so new renters can find it.</>}
        </p>
      ) : t.isOwner ? (
        <>
          {!m && <p className="mt-6 text-slate-700">{t.moveOut ? `${t.renter.name} cancelled their move-out and is staying.` : `${t.renter.name} hasn't asked to move out. They can do it from My applications. If you already agreed on it another way, you can fill in the checklist now.`}</p>}
          {t.status === "approved" && (
            <section className="mt-6 rounded-xl border border-slate-200 p-5">
              <h2 className="text-lg font-semibold">On the day of the inspection</h2>
              <p className="mt-1 text-sm text-slate-600">Walk through the unit together, take the final meter readings and mark each item{t.move_in?.sentAt ? " next to how it was at move-in" : ""}.</p>
              <Link href={`${checklistPath(id, "move_out")}/edit`} className={`${m?.agreedAt ? "btn" : "btn-outline"} mt-4`}>{t.move_out ? "Continue the move-out checklist" : "Start the move-out checklist"}</Link>
            </section>
          )}
          {m && (
            <>
              <details className="mt-6 rounded-xl border border-slate-200 p-5" open={waiting === "owner"}>
                <summary className="cursor-pointer font-semibold">Propose another time</summary>
                <ProposeForm key={slotLabel(m)} id={id} slot={m} today={today} />
              </details>
              <p className="mt-6 text-sm text-slate-600">
                Looking for the next renter? <Link className="text-emerald-700 underline" href={`/dashboard/properties/${t.property.id}/edit`}>Edit the listing</Link> to post it as available from {shortDate(m.moveOutDate)}.
              </p>
            </>
          )}
        </>
      ) : m ? (
        <>
          <details className="mt-6 rounded-xl border border-slate-200 p-5">
            <summary className="cursor-pointer font-semibold">Change the date or the inspection time</summary>
            <MoveOutRequestForm key={m.updatedAt.getTime()} id={id} owner={t.property.owner.name} today={today} current={m} />
          </details>
          <div className="mt-6"><CancelMoveOut id={id} /></div>
        </>
      ) : (
        <>
          <p className="mt-6 text-slate-700">Tell {t.property.owner.name} that you&apos;re ending your rent, and schedule the inspection of the unit. You can change or cancel this later.</p>
          <MoveOutRequestForm id={id} owner={t.property.owner.name} today={today} />
        </>
      )}
    </main>
  );
}

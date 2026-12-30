import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { inviteManager } from "@/app/manage/actions";
import { db } from "@/db";
import { propertyManager } from "@/db/schema";
import { INVITE_DAYS, isExpired, type ManagedPlace } from "@/lib/manage-invite";
import { SITE_URL } from "@/lib/site";
import { InviteForm, InviteLink, RemoveManager } from "./ManagerForms";

/** Who manages a property or building. The owner can invite and remove people; a manager can only look, or leave. */
export default async function Managers({ place, name, owner, userId, back }: {
  place: ManagedPlace; name: string; owner: { id: string; name: string; email: string }; userId: string; back: { href: string; label: string };
}) {
  const rows = await db.query.propertyManager.findMany({
    where: eq(place.kind === "building" ? propertyManager.buildingId : propertyManager.propertyId, place.id),
    orderBy: asc(propertyManager.invitedAt), with: { user: { columns: { name: true, email: true, phone: true } } },
  });
  const isOwner = owner.id === userId;
  const managers = rows.filter((r) => r.user);
  const invited = isOwner ? rows.filter((r) => !r.user) : [];
  const building = place.kind === "building";

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href={back.href} className="text-sm text-slate-500 hover:text-emerald-700">← {back.label}</Link>
      <h1 className="mt-2 text-3xl font-bold">Managers</h1>
      <p className="mt-1 text-slate-600">{name}</p>
      <p className="mt-4 text-sm text-slate-600">
        Managers do the daily work with the owner{building ? ", for every unit in the building" : ""}: the listing, applications and contracts, bookings, bills, issues, move-ins and move-outs.
        They see renters&apos; details and get the same emails. Only the owner can delete the {building ? "building" : "property"}, add or remove managers, and change the contract template and where renters pay.
      </p>

      <ul className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200">
        <li className="p-4">
          <p className="font-semibold">{owner.name}{isOwner && " (you)"} <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Owner</span></p>
          <p className="break-all text-sm text-slate-600">{owner.email}</p>
        </li>
        {managers.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="font-semibold">{m.user!.name}{m.userId === userId && " (you)"}</p>
              <p className="break-all text-sm text-slate-600">{m.user!.email}{m.user!.phone && ` · ${m.user!.phone}`}</p>
            </div>
            {isOwner ? <RemoveManager id={m.id} label="Remove" confirm={`Yes, remove ${m.user!.name}`} />
              : m.userId === userId && <RemoveManager id={m.id} label="Stop managing" confirm="Yes, stop managing" />}
          </li>
        ))}
        {invited.map((m) => {
          const expired = isExpired(m.invitedAt);
          return (
            <li key={m.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 break-all font-semibold">{m.email} <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{expired ? "Invitation expired" : "Invited"}</span></p>
                <RemoveManager id={m.id} label="Cancel invitation" confirm="Yes, cancel it" />
              </div>
              {expired ? <p className="mt-2 text-sm text-slate-600">Invite them again below to make a new link.</p> : <InviteLink url={`${SITE_URL}/manage/${m.token}`} email={m.email} />}
            </li>
          );
        })}
      </ul>

      {isOwner && (
        <section className="mt-8 rounded-xl border border-slate-200 p-5">
          <h2 className="text-lg font-semibold">Add a manager</h2>
          <p className="mt-1 text-sm text-slate-600">
            We&apos;ll email them an invitation, and you&apos;ll get a link you can send them yourself. It works for {INVITE_DAYS} days, only for an account with that email address.
          </p>
          <InviteForm action={inviteManager.bind(null, place)} />
        </section>
      )}
    </main>
  );
}

import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { AcceptInvite } from "@/components/ManagerForms";
import { inviteFor } from "@/lib/manage-invite";
import { getSession } from "@/lib/session";

export const metadata = { title: "Invitation to manage a property · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, session] = await Promise.all([inviteFor(token), getSession()]);
  if (!invite) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">This invitation doesn&apos;t work anymore</h1>
        <p className="mt-3 text-slate-600">It was already used, cancelled or has expired. Ask the owner for a new one.</p>
        {session && <Link href="/dashboard" className="btn mt-6">Go to My listings</Link>}
      </main>
    );
  }
  const next = `/manage/${token}`;
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Invitation</p>
      <h1 className="mt-1 text-3xl font-bold">Manage {invite.name}</h1>
      <p className="mt-4 text-slate-700">
        {invite.owner.name} wants you to manage {invite.place.kind === "building" ? "this building and all its units" : "this property"} with them. You&apos;ll be able to edit the listing,
        answer applications and bookings, prepare contracts, and handle bills, issues, move-ins and move-outs.
      </p>
      <p className="mt-3 text-sm text-slate-600">You&apos;ll see renters&apos; personal details, such as their contact numbers and IDs. Use them only for managing this place.</p>
      {!session ? (
        <>
          <p className="mt-6 text-slate-700">Log in or create a free account with <strong className="break-all">{invite.email}</strong> to accept.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/signup?role=owner&next=${next}`} className="btn">Create an account</Link>
            <Link href={`/login?next=${next}`} className="btn-outline">Log in</Link>
          </div>
        </>
      ) : session.user.email.toLowerCase() !== invite.email ? (
        <div className="mt-6 rounded-md bg-amber-50 p-4 text-sm text-amber-900">
          <p>This invitation is for <strong className="break-all">{invite.email}</strong>, but you&apos;re logged in as <span className="break-all">{session.user.email}</span>. Log out and open the link again with the right account, or ask {invite.owner.name} to invite this address.</p>
          <div className="mt-3"><LogoutButton /></div>
        </div>
      ) : <AcceptInvite token={token} />}
    </main>
  );
}

import Link from "next/link";
import { and, desc, inArray, ne } from "drizzle-orm";
import IssueCard from "@/components/IssueCard";
import { db } from "@/db";
import { issue, issueMessage, property } from "@/db/schema";
import type { IssueStatus } from "@/lib/issue";
import { manages } from "@/lib/manage";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Issues · Oopa" };

const SECTIONS: { status: IssueStatus; title: string }[] = [
  { status: "open", title: "New and open" },
  { status: "in_progress", title: "In progress" },
  { status: "resolved", title: "Resolved" },
];

export default async function OwnerIssues() {
  const { user } = await requireOwner("/dashboard/issues");
  const rows = await db.query.issue.findMany({
    where: and(inArray(issue.propertyId, db.select({ id: property.id }).from(property).where(manages(user.id))), ne(issue.renterId, user.id)),
    orderBy: [desc(issue.urgent), desc(issue.updatedAt)],
    with: {
      property: { columns: { title: true } },
      renter: { columns: { name: true } },
      messages: { orderBy: desc(issueMessage.createdAt), limit: 1, columns: { authorId: true, status: true } },
    },
  });

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:text-emerald-700">← My listings</Link>
      <h1 className="mt-2 text-3xl font-bold">Issues</h1>
      <p className="mt-2 text-sm text-slate-600">
        Repairs, complaints and requests from your renters and guests. Issues about a place you rent yourself are under <Link href="/issues" className="text-emerald-700 underline">My issues</Link>.
      </p>
      {rows.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center text-slate-600">
          No issues. Renters can send one once you&apos;ve approved their lease application or confirmed their booking.
        </div>
      ) : SECTIONS.map(({ status, title }) => {
        const list = rows.filter((i) => i.status === status);
        return list.length > 0 && (
          <section key={status} className="mt-8">
            <h2 className="text-xl font-semibold">{title} ({list.length})</h2>
            <ul className="mt-3 space-y-3">
              {list.map((i) => (
                <IssueCard key={i.id} issue={i} where={`${i.renter.name} · ${i.property.title}`}
                  replied={i.messages[0] && !i.messages[0].status && i.messages[0].authorId === i.renterId ? "New reply" : undefined} />
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import IssueCard from "@/components/IssueCard";
import { db } from "@/db";
import { issue, issueMessage } from "@/db/schema";
import { rentedUnits } from "@/lib/issue-access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "My issues · Oopa" };

export default async function MyIssues() {
  const { user } = await requireUser("/issues");
  const [units, rows] = await Promise.all([
    rentedUnits(user.id),
    db.query.issue.findMany({
      where: eq(issue.renterId, user.id),
      orderBy: desc(issue.updatedAt),
      with: { property: { columns: { title: true } }, messages: { orderBy: desc(issueMessage.createdAt), limit: 1, columns: { authorId: true, status: true } } },
    }),
  ]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">My issues</h1>
        {units.length > 0 && <Link href="/issues/new" className="btn">+ Report an issue</Link>}
      </div>
      <p className="mt-2 text-sm text-slate-600">Repairs, complaints and requests you sent to the owner of the place you rent.</p>
      {rows.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-lg font-medium">No issues yet</p>
          <p className="mt-2 text-sm text-slate-600">
            {units.length > 0 ? "Something broken, or need to ask the owner for something? Send it here."
              : "Once an owner approves your lease application or confirms your booking, you can report issues about that place here."}
          </p>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {rows.map((i) => (
            <IssueCard key={i.id} issue={i} where={i.property.title}
              replied={i.messages[0] && !i.messages[0].status && i.messages[0].authorId !== user.id ? "The owner replied" : undefined} />
          ))}
        </ul>
      )}
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import IssueReplyForm from "@/components/IssueReplyForm";
import IssueStatusButtons from "@/components/IssueStatusButtons";
import { db } from "@/db";
import { issueMessage } from "@/db/schema";
import { ISSUE_STATUS, categoryLabel, issueTime, nextStatuses } from "@/lib/issue";
import { issueFor } from "@/lib/issue-access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Issue · Oopa", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function Entry({ name, mine, at, body, photos }: { name: string; mine: boolean; at: Date; body: string; photos: string[] }) {
  return (
    <li className={`rounded-xl border p-4 ${mine ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200"}`}>
      <p className="text-sm"><strong>{mine ? "You" : name}</strong> <span className="text-xs text-slate-500">· {issueTime(at)}</span></p>
      {body && <p className="mt-2 whitespace-pre-line break-words text-slate-800">{body}</p>}
      {photos.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {photos.map((url, n) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Photo ${n + 1} from ${name}`} className="size-28 rounded-md object-cover" />
            </a>
          ))}
        </div>
      )}
    </li>
  );
}

export default async function IssuePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const { sent } = await searchParams;
  const { user } = await requireUser(`/issues/${id}`);
  // Only the renter who raised it and the owner of the place can see an issue.
  const i = await issueFor(id, user.id);
  if (!i) notFound();
  const messages = await db.query.issueMessage.findMany({
    where: eq(issueMessage.issueId, i.id), orderBy: asc(issueMessage.createdAt), with: { author: { columns: { name: true } } },
  });
  const other = i.isOwner ? i.renter : i.property.owner;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href={i.isOwner ? "/dashboard/issues" : "/issues"} className="text-sm text-slate-500 hover:text-emerald-700">← {i.isOwner ? "Issues" : "My issues"}</Link>
      {sent && !i.isOwner && <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Sent to {other.name}. Their reply will appear here.</p>}
      <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-medium">
        <span className={`rounded-full px-2 py-0.5 ${ISSUE_STATUS[i.status].style}`}>{ISSUE_STATUS[i.status].label}</span>
        {i.urgent && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-800">Urgent</span>}
        <span className="text-slate-500">{categoryLabel(i.category)}</span>
      </div>
      <h1 className="mt-1 break-words text-3xl font-bold">{i.title}</h1>
      <p className="mt-1 text-slate-600">{i.property.title}</p>
      <p className="mt-1 text-sm text-slate-600">
        {i.isOwner ? "Raised by" : "Owner:"} {other.name} · {other.phone && <><a className="underline" href={`tel:${other.phone}`}>{other.phone}</a> · </>}
        <a className="underline" href={`mailto:${other.email}`}>{other.email}</a>
      </p>
      <div className="mt-4"><IssueStatusButtons id={i.id} options={nextStatuses(i.status, i.isOwner)} /></div>

      <ul className="mt-8 space-y-3">
        <Entry name={i.renter.name} mine={!i.isOwner} at={i.createdAt} body={i.description} photos={i.photos} />
        {messages.map((m) => m.status ? (
          <li key={m.id} className="px-4 text-sm text-slate-500">
            {m.authorId === user.id ? "You" : m.author.name} {ISSUE_STATUS[m.status].change} · {issueTime(m.createdAt)}
          </li>
        ) : <Entry key={m.id} name={m.author.name} mine={m.authorId === user.id} at={m.createdAt} body={m.body} photos={m.photos} />)}
      </ul>
      <IssueReplyForm id={i.id} to={other.name} />
    </main>
  );
}

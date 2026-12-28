import Link from "next/link";
import { ISSUE_STATUS, categoryLabel, issueTime, type IssueStatus } from "@/lib/issue";

type Props = {
  issue: { id: string; status: IssueStatus; urgent: boolean; title: string; category: string; createdAt: Date };
  /** The place, and for owners who raised it. */
  where: string;
  /** The other side wrote last. */
  replied?: string;
};

export default function IssueCard({ issue: i, where, replied }: Props) {
  return (
    <li>
      <Link href={`/issues/${i.id}`} className="block rounded-xl border border-slate-200 p-4 hover:border-emerald-600">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className={`rounded-full px-2 py-0.5 ${ISSUE_STATUS[i.status].style}`}>{ISSUE_STATUS[i.status].label}</span>
          {i.urgent && i.status !== "resolved" && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-800">Urgent</span>}
          {replied && <span className="text-emerald-700">{replied}</span>}
        </div>
        <p className="mt-1 font-semibold">{i.title}</p>
        <p className="text-sm text-slate-600">{where}</p>
        <p className="mt-1 text-xs text-slate-500">{categoryLabel(i.category)} · {issueTime(i.createdAt)}</p>
      </Link>
    </li>
  );
}

import Link from "next/link";
import IssueForm from "@/components/IssueForm";
import { rentedUnits } from "@/lib/issue-access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Report an issue · Oopa" };

export default async function NewIssue({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { property: wanted } = await searchParams;
  const { user } = await requireUser(wanted ? `/issues/new?property=${encodeURIComponent(wanted)}` : "/issues/new");
  const units = await rentedUnits(user.id);
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <Link href="/issues" className="text-sm text-slate-500 hover:text-emerald-700">← My issues</Link>
      <h1 className="mt-2 text-3xl font-bold">Report an issue or make a request</h1>
      {units.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-slate-300 p-8 text-slate-600">
          You can do this once an owner approves your lease application or confirms your booking. Until then, contact the owner from their listing.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-600">Only the owner of the place sees this. We&apos;ll email you when they reply.</p>
          <IssueForm units={units} selected={units.find((u) => u.id === wanted)?.id} />
        </>
      )}
    </main>
  );
}

import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { requireOwner } from "@/lib/session";
import { DEFAULT_BNB_TEMPLATE } from "@/lib/bnb-template";
import { BNB_BLANKS } from "@/lib/stay";
import { CONTRACT_BLANKS, LessorProfile } from "@/lib/contract";
import { DEFAULT_CONTRACT_TEMPLATE, upgradeTemplate } from "@/lib/contract-template";
import ContractTemplateForm from "@/components/ContractTemplateForm";
import LessorProfileForm from "@/components/LessorProfileForm";

export const metadata = { title: "My contract template · Oopa" };
export const dynamic = "force-dynamic";

export default async function ContractTemplatePage({ searchParams }: { searchParams: Promise<{ reset?: string; type?: string }> }) {
  const { user } = await requireOwner("/dashboard/contract-template");
  const { reset, type } = await searchParams;
  const bnb = type === "bnb";
  const me = await db.query.user.findFirst({ where: eq(userTable.id, user.id), columns: { name: true, contractTemplate: true, bnbTemplate: true, lessorProfile: true } });
  const profile = LessorProfile.safeParse(me?.lessorProfile ?? {});
  const own = bnb ? me?.bnbTemplate : me?.contractTemplate;
  const template = bnb ? own ?? DEFAULT_BNB_TEMPLATE : upgradeTemplate(own ?? DEFAULT_CONTRACT_TEMPLATE);
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} aria-current={on ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${on ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>{label}</Link>
  );

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <Link href="/dashboard" className="text-sm text-slate-500 hover:text-emerald-700">← My listings</Link>
      <h1 className="mt-2 text-3xl font-bold">My contract template</h1>
      <nav aria-label="Template" className="mt-4 flex w-fit gap-1 rounded-lg bg-slate-100 p-1 text-sm">
        {tab("/dashboard/contract-template", "Contract of lease", !bnb)}
        {tab("/dashboard/contract-template?type=bnb", "Short stays (bed and breakfast)", bnb)}
      </nav>
      {bnb ? <p className="mt-4 text-slate-600">
        Guests read and sign this agreement when they book one of your bed and breakfast units, and you sign it by confirming the booking.
        You don&apos;t need to replace anything in [BRACKETS]: Oopa fills in the guest, dates, prices and house rules for each booking.
      </p> : <p className="mt-4 text-slate-600">
        Every contract you prepare starts from this wording. You don&apos;t need to replace anything in [BRACKETS]: when you prepare a
        contract, Oopa shows a <strong>Contract details</strong> form already filled in from your details below, the listing and the
        renter&apos;s lease application, and puts those answers into the contract for you.
      </p>}
      <div className="mt-6">
        <LessorProfileForm name={me?.name ?? ""} profile={profile.success ? profile.data : { civilStatus: "", citizenship: "", address: "" }} />
      </div>
      <h2 className="mt-10 text-xl font-semibold">{bnb ? "Agreement wording" : "Contract wording"}</h2>
      <p className="mt-1 text-sm text-slate-600">
        {bnb
          ? "Optional. Prices, times, fees and house rules come from each unit, so change the wording only if you want different terms for all your bookings. Agreements already signed don\u2019t change when you edit this."
          : "Optional. Change the wording only if you want different terms for all your contracts, such as the rent due day, penalties or rules. Contracts you already prepared don\u2019t change when you edit this."}
      </p>
      {reset && <p className="mt-4 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Your template is back to Oopa&apos;s default.</p>}
      <p className="mt-4 text-sm text-slate-600">
        {own ? "You're using your own saved template." : "You're using Oopa's default template. Save it to make it your own."}
        {" "}Please have a lawyer check your template before you rely on it.
      </p>

      <details className="mt-6 rounded-xl border border-slate-200 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">What the words in [BRACKETS] are, and how to format</summary>
        <p className="mt-3 text-slate-600">{bnb ? "Each one is filled in from the booking and the unit." : "Each one is replaced by an answer from the Contract details form."} Keep them where you want that answer to appear.</p>
        <table className="mt-3 w-full">
          <tbody>
            {(bnb ? BNB_BLANKS : CONTRACT_BLANKS).map((b) => (
              <tr key={b.blank} className="border-t border-slate-100"><td className="py-1 pr-4 font-mono text-xs">{b.blank}</td><td className="py-1 text-slate-600">{b.label}</td></tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-600">
          <li>Leave an empty line between paragraphs.</li>
          <li>Put <code>**</code> around words to make them bold, like <code>**NO PETS POLICY**</code>.</li>
          <li>Start a line with <code># </code> to center it, like a title.</li>
          <li>A line with only <code>[PAGE BREAK]</code> starts a new page when printed.</li>
        </ul>
      </details>

      <div className="mt-6">
        <ContractTemplateForm key={`${bnb}-${reset}`} kind={bnb ? "bnb" : "lease"} initial={template} isDefault={!own} />
      </div>
    </main>
  );
}

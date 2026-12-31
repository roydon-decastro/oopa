import Link from "next/link";
import { getSession } from "@/lib/session";
import BuildingElevation from "@/components/BuildingElevation";
import { becomeOwner } from "@/app/dashboard/actions";

export const metadata = {
  title: "List your rental property for free · Athom",
  description: "Free listings for Philippine landlords. Manage apartment buildings floor by floor, review applications, and bill sub-metered electricity and water.",
};

const primary = "btn px-8 py-3";
const heading = "display-title";

const features = [
  ["Whole buildings in minutes", "Enter your building once and we create every unit, 101 to 405 and beyond. Update rent or status for a whole floor at once."],
  ["Applications you can compare", "Send your application link to renters you've met. They fill in and sign it online, and you approve or reject it."],
  ["Sub-meter billing", "Type in this month's electricity and water readings; usage and charges are calculated per unit, with a printable statement for each tenant."],
  ["Occupancy at a glance", "See which units are occupied, vacant or unlisted, and how full each building is."],
  ["Your number isn't public", "Only renters who are logged in can see your contact number. Other visitors can't."],
  ["Free to list", "No listing fees and no commission."],
];

const faqs = [
  ["Is it really free?", "Yes. Listing properties and receiving applications is free."],
  ["Can I list a single condo or house?", "Yes. Add single properties and multi-unit buildings from the same account."],
  ["My units have their own Meralco meters.", "Set each utility to sub-metered, included in rent, own meter, or a fixed monthly fee, for the whole building or unit by unit."],
  ["Who sees my tenants' data?", "You, any managers you add for that property, and the renter it belongs to. It's handled under the Data Privacy Act of 2012."],
];

export default async function OwnersPage({ searchParams }: { searchParams: Promise<{ upgrade?: string }> }) {
  const session = await getSession();
  const user = session?.user;
  const { upgrade } = await searchParams;

  const cta = !user ? (
    <Link href="/signup?role=owner" className={primary}>Create a free owner account</Link>
  ) : user.role === "owner" ? (
    <div className="flex flex-wrap gap-3">
      <Link href="/dashboard/buildings/new" className={primary}>Add a building</Link>
      <Link href="/dashboard/properties/new" className="btn-outline px-8 py-3">Add a single property</Link>
    </div>
  ) : (
    <form action={becomeOwner}>
      <p className="mb-3">You&apos;re signed in as a renter. Switch on owner features to list a property.</p>
      <button className={primary}>Start listing as an owner</button>
    </form>
  );

  return (
    <main className="px-3 pt-3 sm:px-4 sm:pt-4">
      <section className="mx-auto max-w-[84rem] overflow-hidden rounded-[2rem] bg-sage">
        <div className="grid items-end gap-12 px-6 pt-10 sm:px-12 lg:grid-cols-[1.15fr_1fr] lg:pt-14">
          <div className="lg:pb-20">
            {upgrade && <p className="mb-8 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900">That page is for property owners.</p>}
            <h1 className="text-[2.35rem] leading-[1.06] font-medium tracking-[-0.025em] sm:text-6xl">Fill your units faster and stop managing them on paper</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed">
              List condos, houses and whole apartment buildings for free. Get applications from renters across the Philippines, and keep occupancy and
              utility billing in one place.
            </p>
            <div className="mt-9">{cta}</div>
          </div>
          <BuildingElevation className="h-auto w-full" />
        </div>
      </section>

      <div className="mx-auto max-w-[84rem] sm:px-5">
        <section className="pt-24">
          <h2 className={heading}>What you get</h2>
          <dl className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([t, d]) => (
              <div key={t} className="card p-7">
                <dt className="section-title">{t}</dt>
                <dd className="mt-2 leading-relaxed text-slate-600">{d}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="pt-28">
          <h2 className={heading}>How it works</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ["Create your account", "Takes a minute. Choose “List my property”."],
              ["Add your property or building", "Photos, rent, advance and deposit, utility rates. Publish when ready."],
              ["Meet renters and choose one", "Renters call you to arrange a viewing. Send your application link to the one you like, then prepare the contract."],
            ].map(([t, d], i) => (
              <li key={t} className="card flex flex-col p-7 md:min-h-64">
                <span className="flex size-12 items-center justify-center rounded-full bg-sage text-lg font-semibold" aria-hidden>{i + 1}</span>
                <h3 className="section-title mt-auto pt-8">{t}</h3>
                <p className="mt-2 leading-relaxed text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
          <Link href="/owners/guide" className="btn-outline mt-6 px-7 py-3">Read the step-by-step guide</Link>
        </section>

        <section className="grid gap-x-16 gap-y-8 pt-28 lg:grid-cols-[1fr_2fr]">
          <h2 className={heading}>Questions</h2>
          <dl className="card divide-y divide-slate-200 px-7">
            {faqs.map(([q, a]) => (
              <div key={q} className="py-6">
                <dt className="text-lg font-semibold">{q}</dt>
                <dd className="mt-1.5 max-w-2xl leading-relaxed text-slate-600">{a}</dd>
              </div>
            ))}
            <div className="py-6"><dt className="text-lg font-semibold">Something else?</dt>
              <dd className="mt-1.5 text-slate-600"><Link href="/owners/guide#faq" className="font-medium text-slate-900 underline underline-offset-4">See more questions and answers</Link></dd></div>
          </dl>
        </section>

        {!user && (
          <section className="flex flex-wrap items-center justify-between gap-6 pt-24">
            <div>
              <h2 className={heading}>Ready to list?</h2>
              <p className="mt-3 text-lg text-slate-600">It&apos;s free, and your first building takes about five minutes.</p>
            </div>
            <Link href="/signup?role=owner" className="btn px-8 py-3">Create a free owner account</Link>
          </section>
        )}
      </div>
    </main>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { getSession } from "@/lib/session";
import { becomeOwner } from "@/app/dashboard/actions";

export const metadata = {
  title: "Step-by-step guide for property owners · Athom",
  description: "How to rent out your property on Athom, from creating an account to returning the deposit, with answers to common questions from owners.",
};

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="font-medium text-slate-900 underline underline-offset-4">{children}</Link>
);
const B = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-slate-900">{children}</strong>;

type Step = { title: string; intro: string; todo: ReactNode[]; note?: ReactNode };
const stages: { id: string; title: string; steps: Step[] }[] = [
  {
    id: "set-up", title: "Get listed",
    steps: [
      {
        title: "Create your owner account",
        intro: "It's free.",
        todo: [
          <>Sign up and choose <B>List my property</B>. If you already have a renter account, press <B>Start listing as an owner</B> on the <A href="/owners">owners page</A> instead.</>,
          <>Add your mobile number in <A href="/dashboard">My listings</A>. Renters who are logged in see it on your listings so they can call you.</>,
        ],
        note: "If you don't add a number, logged-in renters see your email address instead.",
      },
      {
        title: "Add your property or building",
        intro: "Choose the form that fits what you own.",
        todo: [
          <><A href="/dashboard/properties/new">Add a property</A> for one condo, house, room or commercial space.</>,
          <><A href="/dashboard/buildings/new">Add a building</A> for an apartment building, dormitory or boarding house. Enter the floors and units per floor, and Athom creates and numbers every unit for you.</>,
          <>Fill in the rent, advance, deposit, shortest lease, and how electricity and water are charged.</>,
          <>Add clear photos of the actual place, up to 20.</>,
        ],
      },
      {
        title: "Publish what's available",
        intro: "Renters only see what you publish. Drafts stay private.",
        todo: [
          <>For a single property, press <B>Publish listing</B>.</>,
          <>For a building, open its floor plan from <A href="/dashboard">My listings</A>, tick the occupied units and mark them occupied. Then tick the vacant ones and list them.</>,
          <>If a unit is occupied but will be free soon, use <B>Occupied, available from</B> to post it with the date.</>,
        ],
      },
    ],
  },
  {
    id: "find-a-renter", title: "Choose a renter",
    steps: [
      {
        title: "Take calls and show the place",
        intro: "Interested renters call or email you directly. Agree on a viewing time between yourselves.",
        todo: [
          <>Show the unit and go through the rent, deposit and house rules in person.</>,
          <>When you both want to go ahead, find the unit in <A href="/dashboard">My listings</A> and copy its <B>application link</B>. Send it only to that renter.</>,
        ],
        note: "Renters can't apply without that link, so you only get applications from people you've already spoken to.",
      },
      {
        title: "Review the lease application",
        intro: "The renter fills in and signs the application online. You get an email when it arrives.",
        todo: [
          <>Open it in <A href="/dashboard/applications">Applications</A> and check their work details, IDs and who will live there.</>,
          <>Press <B>Approve</B> or <B>Reject</B>. The renter is told by email either way. <B>Mark reviewing</B> is there if you need more time.</>,
        ],
      },
      {
        title: "Prepare and sign the contract",
        intro: "Athom fills in a contract of lease from your template and the renter's application.",
        todo: [
          <>Set up your <A href="/dashboard/contract-template">contract template</A> once, with your details and your own wording. Have a lawyer check it.</>,
          <>On the approved application, prepare the contract, check it, and send it to the renter to review online.</>,
          <>Print two copies and sign them on paper, with two witnesses.</>,
          <>Collect the advance and deposit directly from the renter.</>,
        ],
        note: "Sending the contract takes a whole unit off the site. Rooms rented by the bed stay listed while they have free beds.",
      },
    ],
  },
  {
    id: "during-the-lease", title: "During the lease",
    steps: [
      {
        title: "Do the move-in checklist together",
        intro: "This is your record of how the unit looked on day one. You'll need it when the renter leaves.",
        todo: [
          <>From the application, open the <B>Move-in checklist</B>. Note the condition of each item, take photos, and enter the first meter readings.</>,
          <>Send it to the renter, who confirms it or adds comments. The unit is then marked occupied.</>,
        ],
      },
      {
        title: "Send the electricity and water bills",
        intro: "This is for units with sub-meters. You can skip it if utilities are included, or if the renter has their own account.",
        todo: [
          <>In <A href="/dashboard/bills/settings">Bill settings</A>, add the accounts renters can pay to and how many days they have to pay.</>,
          <>Each month, enter the new meter readings. Athom works out the charge and the renter sees the bill right away, so check the numbers before you save.</>,
          <>The renter pays you directly and marks the bill as paid. Check your account, then confirm it in <A href="/dashboard/bills">Bills</A>.</>,
        ],
      },
      {
        title: "Handle repairs and requests",
        intro: "Renters can report a problem with photos, and you get an email.",
        todo: [
          <>Reply and update the status in <A href="/dashboard/issues">Issues</A>, so there&apos;s a record of what was agreed and when.</>,
        ],
      },
    ],
  },
  {
    id: "moving-out", title: "When they move out",
    steps: [
      {
        title: "Inspect the unit and settle the deposit",
        intro: "The renter gives notice on Athom and proposes an inspection time. You can accept it or suggest another.",
        todo: [
          <>Walk through the unit together with the <B>Move-out checklist</B>. It shows each item&apos;s condition at move-in beside its condition now.</>,
          <>Enter the final meter readings, any repair costs and other deductions. Athom works out how much of the deposit to return.</>,
          <>Return the money directly to the renter, then relist the unit in <A href="/dashboard">My listings</A>.</>,
        ],
      },
    ],
  },
];

const faqs: { title: string; items: [string, ReactNode][] }[] = [
  {
    title: "Cost and payments",
    items: [
      ["Is Athom really free?", <>Yes. There are no listing fees and no commission right now. If that ever changes, we&apos;ll tell you before you&apos;re charged.</>],
      ["Does Athom collect the rent or deposit?", <>No. Renters pay you directly, and Athom never holds your money. It creates electricity and water bills, but it doesn&apos;t bill or track the monthly rent.</>],
      ["A renter says they paid a bill, but I didn't receive it.", <>Open the bill and choose <B>Not received</B>. It goes back to unpaid. If it&apos;s still unpaid at the next reading, the amount is added to the new bill as a previous balance.</>],
    ],
  },
  {
    title: "Listings",
    items: [
      ["Can I list just one condo or house?", <>Yes. You can also have single properties and whole buildings in the same account.</>],
      ["Can I rent out by the bed?", <>Yes. Add the building as a dormitory or boarding house. Each room keeps its own count of beds taken and stays listed while there&apos;s a free one.</>],
      ["Can I post a unit that still has a tenant?", <>Yes. Use <B>Occupied, available from</B> and choose the date it becomes free. Renters see that date on the listing.</>],
      ["My units have their own Meralco meters. What do I choose?", <>Choose <B>own meter</B> for electricity, so no bill is made for it. You can set electricity and water separately, for the whole building or for one unit.</>],
      ["Can I offer short stays?", <>Yes. List the place as a bed and breakfast with a price per night. Guests request dates and sign a short-stay agreement online, and you confirm or decline in <A href="/dashboard/bookings">Bookings</A>. Athom blocks double bookings, and you can block dates yourself.</>],
      ["How do I take a listing down?", <>Choose <B>Unpublish</B> in My listings. Renters stop seeing it and you can publish it again at any time.</>],
    ],
  },
  {
    title: "Renters and contracts",
    items: [
      ["Who can see my phone number?", <>Only people who are logged in. Visitors without an account don&apos;t see your number or your email.</>],
      ["I sent the application link to the wrong person.", <>Choose <B>Make a new link</B> next to it. The old link stops working.</>],
      ["Does Athom check renters for me?", <>No. Athom isn&apos;t a broker and isn&apos;t part of your lease. Meet the renter, check their original IDs and proof of income, and decide for yourself.</>],
      ["Is the contract signed online?", <>No. The renter reviews it online, then you both sign printed copies. Only the lease application and the short-stay agreement are signed on Athom.</>],
      ["Is there a limit on how much I can raise the rent?", <>There may be. The Rent Control Act (RA 9653) and later government rules limit increases for some lower-priced homes, and the limits change. Check the current rules or ask a lawyer before raising the rent.</>],
    ],
  },
  {
    title: "Your account",
    items: [
      ["Can someone else help me manage my property?", <>Yes. Open <B>Managers</B> on the property or building and invite them by email. They can handle listings, applications, bills and issues. Only you can delete the place, choose its managers, or change your contract template and bill settings.</>],
      ["Who can see my tenants' information?", <>You, the managers you add for that property, and the renter it belongs to. It&apos;s handled under the Data Privacy Act of 2012, as our <A href="/privacy">privacy policy</A> explains.</>],
      ["Can I use Athom on my phone?", <>Yes. Everything in this guide works in your phone&apos;s browser.</>],
    ],
  },
];

export default async function OwnerGuidePage() {
  const user = (await getSession())?.user;
  const cta = !user ? <Link href="/signup?role=owner" className="btn px-7 py-3">Create a free owner account</Link>
    : user.role === "owner" ? <Link href="/dashboard" className="btn px-7 py-3">Go to My listings</Link>
    : <form action={becomeOwner}><button className="btn px-7 py-3">Start listing as an owner</button></form>;
  // Steps are numbered straight through all the stages.
  const firstOf = stages.map((_, i) => stages.slice(0, i).reduce((n, s) => n + s.steps.length, 1));
  const jump = [...stages, { id: "faq", title: "Common questions" }];

  return (
    <main className="px-3 pt-3 sm:px-4 sm:pt-4">
      <header className="mx-auto max-w-[84rem] rounded-[2rem] bg-sage px-5 py-9 sm:px-12 sm:py-16">
        <h1 className="max-w-3xl text-3xl leading-[1.1] font-medium tracking-[-0.025em] sm:text-5xl">How to rent out your property on Athom</h1>
        <p className="mt-4 max-w-2xl leading-relaxed sm:mt-6 sm:text-lg">
          Ten steps, from creating your account to returning the deposit. Do the first three today. The rest come up as you find a renter.
        </p>
        <div className="mt-6 sm:mt-8">{cta}</div>
      </header>

      <div className="mx-auto max-w-[84rem] gap-x-14 sm:px-5 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="On this page" className="px-2 pt-7 sm:px-0 lg:pt-20">
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium lg:sticky lg:top-8 lg:flex-col lg:text-base">
            {jump.map((s) => (
              <li key={s.id}><a href={`#${s.id}`} className="block py-1.5 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900">{s.title}</a></li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          {stages.map((stage, s) => (
            <section key={stage.id} id={stage.id} className="scroll-mt-4 pt-10 sm:pt-20">
              <h2 className="px-2 text-2xl font-medium tracking-tight sm:px-0 sm:text-4xl">{stage.title}</h2>
              <ol start={firstOf[s]} className="card mt-4 divide-y divide-slate-200 px-5 sm:mt-7 sm:px-8">
                {stage.steps.map((step, i) => (
                  <li key={step.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 py-6 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-x-6 sm:py-9">
                    <span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-sage font-semibold sm:size-12 sm:text-lg">{firstOf[s] + i}</span>
                    <div className="max-w-2xl pt-1 sm:pt-2">
                      <h3 className="text-lg leading-snug font-semibold sm:text-xl">{step.title}</h3>
                      <p className="mt-1.5 leading-relaxed text-slate-600">{step.intro}</p>
                      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-slate-600 marker:text-slate-400">
                        {step.todo.map((t, k) => <li key={k}>{t}</li>)}
                      </ul>
                      {step.note && <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">{step.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          <section id="faq" className="scroll-mt-4 pt-12 sm:pt-24">
            <h2 className="px-2 text-2xl font-medium tracking-tight sm:px-0 sm:text-4xl">Common questions</h2>
            {faqs.map((g) => (
              <div key={g.title} className="mt-6 sm:mt-9">
                <h3 className="px-2 text-lg font-semibold sm:px-0">{g.title}</h3>
                <div className="card mt-3 divide-y divide-slate-200 px-5 sm:px-8">
                  {g.items.map(([q, a]) => (
                    <details key={q} className="group">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
                        {q}
                        <svg viewBox="0 0 20 20" className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="m5 7.5 5 5 5-5" /></svg>
                      </summary>
                      <p className="max-w-2xl pb-5 leading-relaxed text-slate-600">{a}</p>
                    </details>
                  ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>
    </main>
  );
}

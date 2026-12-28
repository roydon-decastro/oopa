import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import BillSettingsForm from "@/components/BillSettingsForm";
import { billSettingsOf } from "@/lib/bill";
import { requireOwner } from "@/lib/session";

export const metadata = { title: "Bill settings · Oopa" };

export default async function BillSettingsPage() {
  const { user } = await requireOwner("/dashboard/bills/settings");
  const me = await db.query.user.findFirst({ where: eq(userTable.id, user.id), columns: { billSettings: true, phone: true, email: true } });
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link href="/dashboard/bills" className="text-sm text-slate-500 hover:text-emerald-700">← Utility bills</Link>
      <h1 className="mt-2 text-3xl font-bold">Bill settings</h1>
      <p className="mt-1 text-slate-600">What goes on the electricity and water bills your renters see, for all your units.</p>
      <BillSettingsForm initial={billSettingsOf(me?.billSettings)} contact={[me?.phone, me?.email].filter(Boolean).join(" and ")} />
    </main>
  );
}

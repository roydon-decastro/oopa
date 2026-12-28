import { z } from "zod";
import type { MeterReading } from "@/db/schema";
import type { Utility } from "./utilities";

// Utility bills. Every meter reading with a charge is one bill. Dates are "YYYY-MM-DD" strings, in Philippine time.

const pct = z.coerce.number({ message: "Enter each extra charge as a percentage, e.g. 5." }).min(0, "Extra charges can't be negative.").max(100, "An extra charge can't be more than 100%.").default(0);
const Extras = z.object({ maintenancePct: pct, environmentalPct: pct, vatPct: pct });
export type ExtraRates = z.infer<typeof Extras>;
const NO_EXTRAS: ExtraRates = { maintenancePct: 0, environmentalPct: 0, vatPct: 0 };

export const MAX_ACCOUNTS = 5;

/** What an owner puts on their bills, saved on user.billSettings. */
export const BillSettings = z.object({
  dueDays: z.coerce.number({ message: "Enter the days to pay as a number." }).int("Enter the days to pay as a whole number.").min(0, "Days to pay can't be negative.").max(60, "Give at most 60 days to pay.").default(9),
  electricity: Extras.default(NO_EXTRAS),
  water: Extras.default(NO_EXTRAS),
  accounts: z.array(z.object({
    bank: z.string().trim().min(1, "Enter the bank or e-wallet of each account.").max(40),
    number: z.string().trim().min(1, "Enter the number of each account.").max(40),
    name: z.string().trim().min(1, "Enter the account name of each account.").max(80),
  })).max(MAX_ACCOUNTS).default([]),
  warning: z.string().trim().max(300, "Keep the late payment reminder under 300 characters.").default(""),
  notes: z.string().trim().max(1500, "Keep the notes under 1,500 characters.").default(""),
});
export type BillSettingsData = z.infer<typeof BillSettings>;
export const DEFAULT_BILL_SETTINGS: BillSettingsData = BillSettings.parse({});
export const billSettingsOf = (saved: unknown): BillSettingsData => BillSettings.safeParse(saved ?? {}).data ?? DEFAULT_BILL_SETTINGS;

const centavos = (n: number) => Math.round(n * 100) / 100;

/** The charges added to a usage charge. VAT applies to the usage charge and the other two. */
export function extraCharges(amount: number, r: ExtraRates) {
  const maintenancePhp = centavos((amount * r.maintenancePct) / 100);
  const environmentalPhp = centavos((amount * r.environmentalPct) / 100);
  return { maintenancePhp, environmentalPhp, vatPhp: centavos(((amount + maintenancePhp + environmentalPhp) * r.vatPct) / 100) };
}

type Charges = Pick<MeterReading, "amountPhp" | "maintenancePhp" | "environmentalPhp" | "vatPhp">;
/** A bill's own total, without earlier unpaid bills. */
export const billCharges = (r: Charges) => centavos((r.amountPhp ?? 0) + r.maintenancePhp + r.environmentalPhp + r.vatPhp);

/** A renter's time in a unit. `start` is the day of their starting reading, so a charge up to that day isn't theirs. */
export type Tenancy = { applicationId: string; renterId: string; renterName: string; start: string; end: string | null };

const hasReading = (t: Tenancy, r: Pick<MeterReading, "readingDate" | "amountPhp">) =>
  (r.amountPhp != null ? r.readingDate > t.start : r.readingDate >= t.start) && (t.end == null || r.readingDate <= t.end);

/** When one renter follows another in a whole unit, the earlier one's time ends when the next one's starts. */
export function inOrder(tenancies: Tenancy[], perBed: boolean): Tenancy[] {
  if (perBed) return tenancies;
  const sorted = [...tenancies].sort((a, b) => a.start.localeCompare(b.start));
  return sorted.map((t, i) => {
    const next = sorted[i + 1]?.start;
    return next && (t.end == null || next < t.end) ? { ...t, end: next } : t;
  });
}

/** Who a reading belongs to: one renter in a whole unit, everyone living there in a per-bed room, or nobody. */
export function tenantsOf(r: Pick<MeterReading, "readingDate" | "amountPhp">, tenancies: Tenancy[], perBed: boolean): Tenancy[] {
  const all = tenancies.filter((t) => hasReading(t, r));
  return perBed ? all : all.slice(-1);
}

export type BillStatus = "unpaid" | "overdue" | "marked" | "paid";
export type Bill = MeterReading & {
  amountPhp: number;
  tenants: Tenancy[];
  chargesPhp: number;
  previousBalancePhp: number;
  totalPhp: number;
  status: BillStatus;
  /** The bills one payment of this total settles: this one and the earlier ones in its balance. */
  settles: string[];
  /** A newer bill that has this one's amount in its previous balance, or was paid together with it. */
  carriedTo: string | null;
};

const samePayment = (a: MeterReading, b: MeterReading) => (a.paidAt?.getTime() ?? null) === (b.paidAt?.getTime() ?? null);

/**
 * The bills of one unit, newest first. Unpaid earlier bills of the same renter and utility are added as the previous
 * balance, and paid along with it. Bills nobody can be matched to, and shared rooms, each stand on their own.
 */
export function billsOf(readings: MeterReading[], tenancies: Tenancy[], opts: { perBed: boolean; today: string }): Bill[] {
  const rows = readings.filter((r): r is MeterReading & { amountPhp: number } => r.amountPhp != null)
    .sort((a, b) => a.readingDate.localeCompare(b.readingDate))
    .map((r) => ({ r, tenants: tenantsOf(r, tenancies, opts.perBed) }));
  return rows.map(({ r, tenants }): Bill => {
    const linked = opts.perBed || !tenants.length ? [] : rows.filter((o) =>
      o.r.id !== r.id && o.r.utility === r.utility && o.tenants[0]?.applicationId === tenants[0].applicationId && samePayment(o.r, r));
    const earlier = linked.filter((o) => o.r.readingDate < r.readingDate);
    const chargesPhp = billCharges(r);
    const previousBalancePhp = centavos(earlier.reduce((s, o) => s + billCharges(o.r), 0));
    return {
      ...r, tenants, chargesPhp, previousBalancePhp, totalPhp: centavos(chargesPhp + previousBalancePhp),
      status: r.confirmedAt ? "paid" : r.paidAt ? "marked" : r.dueDate && r.dueDate < opts.today ? "overdue" : "unpaid",
      settles: [r.id, ...earlier.map((o) => o.r.id)],
      carriedTo: linked.filter((o) => o.r.readingDate > r.readingDate).at(-1)?.r.id ?? null,
    };
  }).reverse();
}

export const BILL_STATUS: Record<BillStatus, { label: string; style: string }> = {
  unpaid: { label: "To pay", style: "bg-amber-100 text-amber-800" },
  overdue: { label: "Overdue", style: "bg-red-100 text-red-700" },
  marked: { label: "Marked paid, waiting for the owner", style: "bg-blue-100 text-blue-800" },
  paid: { label: "Paid", style: "bg-emerald-100 text-emerald-800" },
};

export const monthLabel = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
const dueLabel = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const amount = (n: number) => (n ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0");

const TAGLINE: Record<Utility, string> = {
  water: "Every drop counts. Conserve water. Save mother earth.",
  electricity: "Every watt counts. Conserve energy. Save mother earth.",
};

type BillUnit = {
  title: string; unitLabel: string | null; type: string; street: string | null; barangay: string | null; city: string; province: string;
  building: { name: string } | null; owner: { name: string; email: string; phone: string | null; billSettings: unknown };
};

/** Everything printed on a bill, so the page and the PDF always say the same. `accountName` is who it's addressed to. */
export function billSheet(b: Bill, u: BillUnit, accountName: string) {
  const s = billSettingsOf(u.owner.billSettings);
  const water = b.utility === "water";
  return {
    title: `${u.building?.name ?? u.title} ${water ? "Water" : "Electric"} Bill`,
    about: [
      ["Unit", u.unitLabel ?? u.title],
      ["Address", [u.street, u.barangay, u.city, u.province].filter(Boolean).join(", ")],
      ["Account Name", accountName],
      ["SoA For Month Of", monthLabel(b.readingDate)],
      ["Rate Class", u.type === "commercial" ? "Commercial" : "Residential"],
    ],
    metering: [
      ["Reading Date", b.readingDate],
      ["Present Reading", num(b.reading)],
      ["Previous Reading", b.previousReading == null ? "" : num(b.previousReading)],
      [`Consumption (${water ? "m³" : "kWh"})`, num(b.consumption ?? 0)],
      ["Rate", `PHP ${(b.ratePhp ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} per ${water ? "m³" : "kWh"}`],
    ],
    summary: [
      ["Billing Period From", b.previousDate ?? ""],
      ["Billing Period To", b.readingDate],
      ["Current Charges", amount(b.amountPhp)],
      ["Previous Balance", amount(b.previousBalancePhp)],
      ["Maintenance Service Charge", amount(b.maintenancePhp)],
      ["Environmental Charge", amount(b.environmentalPhp)],
      ["VAT", amount(b.vatPhp)],
    ],
    total: `PHP ${amount(b.totalPhp)}`,
    due: b.dueDate ? dueLabel(b.dueDate) : null,
    paid: b.status === "paid" ? "PAID" : null,
    accounts: s.accounts,
    warning: s.warning,
    notes: [...s.notes.split("\n").map((l) => l.trim()).filter(Boolean),
      `For inquiries and concerns, please ${u.owner.phone ? `call ${u.owner.phone} or ` : ""}email ${u.owner.email}`],
    tagline: TAGLINE[b.utility],
  };
}
export type BillSheetData = ReturnType<typeof billSheet>;

/** The settings form: blank account rows are left out. */
export function parseBillSettings(fd: FormData): { data: BillSettingsData } | { error: string } {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const extras = (u: Utility) => ({ maintenancePct: s(`${u}_maintenancePct`) || 0, environmentalPct: s(`${u}_environmentalPct`) || 0, vatPct: s(`${u}_vatPct`) || 0 });
  const accounts = Array.from({ length: MAX_ACCOUNTS }, (_, i) => ({ bank: s(`bank${i}`), number: s(`number${i}`), name: s(`name${i}`) }))
    .filter((a) => a.bank || a.number || a.name);
  const parsed = BillSettings.safeParse({ dueDays: s("dueDays") || undefined, electricity: extras("electricity"), water: extras("water"), accounts, warning: s("warning"), notes: s("notes") });
  return parsed.success ? { data: parsed.data } : { error: parsed.error.issues[0].message };
}

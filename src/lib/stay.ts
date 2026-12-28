import { z } from "zod";
import { counted, fillBlanks, longDate, pesoWords } from "./contract";

// Bed and breakfast units: rented by the night. Dates are "YYYY-MM-DD" strings, in Philippine time.

export const isBnb = (p: { type: string }) => p.type === "bnb";

/** How far ahead guests can book. */
export const BOOKING_WINDOW_DAYS = 365;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter check-in and check-out times.");
const pesos = (what: string) => z.coerce.number({ message: `Enter a valid ${what}.` }).min(0, `The ${what} can't be negative.`).max(1_000_000, `That ${what} is too high.`);

/** A bed and breakfast unit's settings, saved on the listing (property.stay). */
export const StayTerms = z.object({
  minNights: z.coerce.number().int().min(1, "The minimum stay is 1 night.").max(90, "The longest minimum stay is 90 nights.").default(1),
  maxNights: z.coerce.number().int().min(1).max(90, "The maximum stay is 90 nights. For longer stays, lease the unit monthly.").default(30),
  maxGuests: z.coerce.number().int().min(1, "Enter how many guests can stay.").max(50, "At most 50 guests.").default(2),
  checkInTime: time.default("14:00"),
  checkOutTime: time.default("12:00"),
  cleaningFeePhp: pesos("cleaning fee").default(0),
  depositPhp: pesos("security deposit").default(0),
  downPaymentPhp: pesos("down payment").default(0),
  freeCancelDays: z.coerce.number().int().min(0).max(60, "Free cancellation can be up to 60 days before check-in.").default(3),
  breakfast: z.boolean().default(true),
  houseRules: z.string().trim().max(5000).default(""),
});
export type StayTermsData = z.infer<typeof StayTerms>;

export const DEFAULT_STAY: StayTermsData = StayTerms.parse({});

/** The settings saved on a unit, or the defaults when there are none yet. */
export const stayTermsOf = (p: { stay: unknown }): StayTermsData => StayTerms.safeParse(p.stay ?? {}).data ?? DEFAULT_STAY;

export const NightlyRate = z.coerce.number({ message: "Enter the price per night." }).positive("The price per night must be more than ₱0.").max(1_000_000, "That price per night is too high.");

/** The nightly price and stay settings from the listing form. */
export function parseStay(formData: FormData): { nightlyRatePhp: number; stay: StayTermsData } | { error: string } {
  const rate = NightlyRate.safeParse(formData.get("nightlyRatePhp") || undefined);
  if (!rate.success) return { error: rate.error.issues[0].message };
  const raw = Object.fromEntries(Object.keys(StayTerms.shape).map((k) => [k, formData.get(k) || undefined]));
  // A cleared "free cancellation" box means 0 days, not the default.
  const stay = StayTerms.safeParse({ ...raw, freeCancelDays: formData.get("freeCancelDays") || 0, breakfast: formData.get("breakfast") === "on", houseRules: formData.get("stayHouseRules") ?? "" });
  if (!stay.success) return { error: stay.error.issues[0].message };
  if (stay.data.maxNights < stay.data.minNights) return { error: "The maximum stay can't be shorter than the minimum stay." };
  return { nightlyRatePhp: rate.data, stay: stay.data };
}

// ---------- Dates ----------

export function isIsoDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The error for a move-out date an owner entered, or null when it's fine. */
export function vacantFromProblem(d: string): string | null {
  if (!isIsoDate(d)) return "Choose the date the unit becomes available.";
  if (d < todayPH()) return "The availability date can't be in the past. If the unit is free now, list it as vacant.";
  if (d > addDays(todayPH(), 730)) return "Choose a date within the next two years.";
  return null;
}

/** Today's date in the Philippines. */
export const todayPH = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

export const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

export const nightsBetween = (checkIn: string, checkOut: string) =>
  Math.round((Date.parse(checkOut + "T00:00:00Z") - Date.parse(checkIn + "T00:00:00Z")) / 864e5);

export const shortDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "UTC" });

/** "14:00" → "2:00 PM" */
export function clock(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const nightsLabel = (n: number) => `${n} night${n === 1 ? "" : "s"}`;

/** Dates already taken. `checkOut` itself is free: one guest can leave the day another arrives. */
export type Taken = { checkIn: string; checkOut: string };
export const overlaps = (a: Taken, b: Taken) => a.checkIn < b.checkOut && b.checkIn < a.checkOut;

/** Why these dates can't be booked, or null when they can. */
export function stayProblem(dates: Taken, terms: StayTermsData, taken: Taken[], opts: { today: string; availableFrom?: string | null }): string | null {
  if (!isIsoDate(dates.checkIn) || !isIsoDate(dates.checkOut)) return "Choose your check-in and check-out dates.";
  const nights = nightsBetween(dates.checkIn, dates.checkOut);
  if (nights < 1) return "Check-out must be after check-in.";
  if (dates.checkIn < opts.today) return "Check-in can't be in the past.";
  if (opts.availableFrom && dates.checkIn < opts.availableFrom) return `This place can be booked from ${shortDate(opts.availableFrom)}.`;
  if (dates.checkOut > addDays(opts.today, BOOKING_WINDOW_DAYS)) return "You can book up to a year ahead.";
  if (nights < terms.minNights) return `The minimum stay is ${nightsLabel(terms.minNights)}.`;
  if (nights > terms.maxNights) return `The maximum stay is ${nightsLabel(terms.maxNights)}.`;
  if (taken.some((t) => overlaps(dates, t))) return "Some of those nights are already booked. Choose other dates.";
  return null;
}

// ---------- Price ----------

/** The price of a stay, frozen on the booking when the guest signs. */
export type StayQuote = {
  nights: number; nightlyRatePhp: number; cleaningFeePhp: number; totalPhp: number;
  depositPhp: number; downPaymentPhp: number; balancePhp: number;
};

const centavos = (n: number) => Math.round(n * 100) / 100;

export function quoteFor(nights: number, nightlyRatePhp: number, t: StayTermsData): StayQuote {
  const totalPhp = centavos(nights * nightlyRatePhp + t.cleaningFeePhp);
  const downPaymentPhp = Math.min(t.downPaymentPhp, totalPhp);
  return {
    nights, nightlyRatePhp, cleaningFeePhp: t.cleaningFeePhp, totalPhp,
    depositPhp: t.depositPhp, downPaymentPhp, balancePhp: centavos(totalPhp - downPaymentPhp),
  };
}

/** What happens to the guest's money if they cancel. Goes into the agreement. */
export function cancellationTerms(t: StayTermsData, q?: Pick<StayQuote, "downPaymentPhp">): string {
  const kept = (q ? q.downPaymentPhp : t.downPaymentPhp) > 0 ? "the down payment" : "the price of one (1) night";
  return t.freeCancelDays > 0
    ? `If the GUEST cancels at least ${counted(t.freeCancelDays, "day")} before the check-in date, everything paid shall be refunded in full. If the GUEST cancels later than that, the GUEST shall pay, or the HOST may keep, ${kept}, and the rest shall be refunded.`
    : `If the GUEST cancels before the check-in date, the GUEST shall pay, or the HOST may keep, ${kept}, and the rest shall be refunded.`;
}

/** The same rules in plain words, for the listing page. */
export function cancellationSummary(t: StayTermsData): string {
  const kept = t.downPaymentPhp > 0 ? "the host keeps the down payment" : "you owe the price of 1 night";
  return t.freeCancelDays > 0 ? `Free until ${t.freeCancelDays} day${t.freeCancelDays === 1 ? "" : "s"} before check-in. After that, ${kept}.` : `If you cancel, ${kept}.`;
}

// ---------- The guest's details ----------

const req = (max: number, msg: string) => z.string().trim().min(1, msg).max(max);

export const GuestForm = z.object({
  fullName: req(120, "Enter your full name."),
  contactNumber: req(60, "Enter your contact number."),
  address: req(300, "Enter your home address."),
  idType: req(60, "Enter the type of your ID, e.g. Driver's license."),
  idNumber: req(60, "Enter your ID number."),
  otherGuests: z.string().trim().max(3000).default(""),
  arrival: z.string().trim().max(60).default(""),
  message: z.string().trim().max(1000).default(""),
});
export type GuestFormData = z.infer<typeof GuestForm>;

export const otherGuestNames = (f: Pick<GuestFormData, "otherGuests">) => f.otherGuests.split("\n").map((l) => l.trim()).filter(Boolean);

// ---------- The short-stay agreement ----------

export const BNB_BLANKS: { blank: string; label: string }[] = [
  { blank: "[HOST NAME]", label: "Your full name" },
  { blank: "[HOST ADDRESS]", label: "Your address (the unit's address if you haven't saved one)" },
  { blank: "[HOST CONTACT]", label: "Your mobile number, or email if none" },
  { blank: "[GUEST NAME]", label: "Guest's full name" },
  { blank: "[GUEST ADDRESS]", label: "Guest's home address" },
  { blank: "[GUEST CONTACT]", label: "Guest's contact number" },
  { blank: "[GUEST ID]", label: "Guest's ID type and number" },
  { blank: "[OTHER GUESTS]", label: "Names of the other guests" },
  { blank: "[NUMBER OF GUESTS]", label: "How many guests will stay" },
  { blank: "[MAX GUESTS]", label: "Most guests the unit allows" },
  { blank: "[PROPERTY]", label: "Name of the unit" },
  { blank: "[PROPERTY ADDRESS]", label: "Address of the unit" },
  { blank: "[CHECK IN DATE]", label: "Check-in date" },
  { blank: "[CHECK IN TIME]", label: "Check-in time" },
  { blank: "[CHECK OUT DATE]", label: "Check-out date" },
  { blank: "[CHECK OUT TIME]", label: "Check-out time" },
  { blank: "[NIGHTS]", label: "Number of nights" },
  { blank: "[NIGHTLY RATE]", label: "Price per night" },
  { blank: "[CLEANING FEE]", label: "Cleaning fee" },
  { blank: "[TOTAL]", label: "Total for the stay" },
  { blank: "[DOWN PAYMENT]", label: "Down payment" },
  { blank: "[BALANCE]", label: "Balance after the down payment" },
  { blank: "[SECURITY DEPOSIT]", label: "Refundable security deposit" },
  { blank: "[CANCELLATION TERMS]", label: "Refund rules, from the unit's free cancellation days" },
  { blank: "[BREAKFAST]", label: "Whether breakfast is included" },
  { blank: "[HOUSE RULES]", label: "The unit's house rules" },
];

export type StayParties = {
  hostName: string; hostAddress: string; hostContact: string; property: string; propertyAddress: string;
};

/** Fills the short-stay agreement for one booking. The guest sees and signs exactly this text. */
export function fillStayAgreement(template: string, x: {
  parties: StayParties; dates: Taken; guests: number; terms: StayTermsData; quote: StayQuote; form: GuestFormData;
}): string {
  const { parties: p, terms: t, quote: q, form: f } = x;
  const peso = (n: number) => (n > 0 ? pesoWords(n) : "NONE");
  const others = otherGuestNames(f);
  const rules = t.houseRules.split("\n").map((l) => l.trim()).filter(Boolean);
  return fillBlanks(template, {
    "[HOST NAME]": p.hostName.trim().toUpperCase(),
    "[HOST ADDRESS]": p.hostAddress.trim(),
    "[HOST CONTACT]": p.hostContact.trim(),
    "[GUEST NAME]": f.fullName.trim().toUpperCase(),
    "[GUEST ADDRESS]": f.address.trim(),
    "[GUEST CONTACT]": f.contactNumber.trim(),
    "[GUEST ID]": [f.idType, f.idNumber].map((s) => s.trim()).filter(Boolean).join(" "),
    "[OTHER GUESTS]": others.length ? others.join("; ") : "none",
    "[NUMBER OF GUESTS]": counted(x.guests, "guest"),
    "[MAX GUESTS]": counted(t.maxGuests, "guest"),
    "[PROPERTY]": p.property,
    "[PROPERTY ADDRESS]": p.propertyAddress,
    "[CHECK IN DATE]": longDate(x.dates.checkIn),
    "[CHECK IN TIME]": clock(t.checkInTime),
    "[CHECK OUT DATE]": longDate(x.dates.checkOut),
    "[CHECK OUT TIME]": clock(t.checkOutTime),
    "[NIGHTS]": counted(q.nights, "night").toUpperCase(),
    "[NIGHTLY RATE]": pesoWords(q.nightlyRatePhp),
    "[CLEANING FEE]": peso(q.cleaningFeePhp),
    "[TOTAL]": pesoWords(q.totalPhp),
    "[DOWN PAYMENT]": peso(q.downPaymentPhp),
    "[BALANCE]": peso(q.balancePhp),
    "[SECURITY DEPOSIT]": peso(q.depositPhp),
    "[CANCELLATION TERMS]": cancellationTerms(t, q),
    "[BREAKFAST]": t.breakfast ? "Breakfast for each registered guest is included in the price for every night of the stay." : "Breakfast is not included in the price.",
    "[HOUSE RULES]": rules.length ? rules.map((r, i) => `${String.fromCharCode(97 + (i % 26))}. ${r}`).join("\n") : "None, other than those stated in this agreement.",
  });
}

// ---------- Status ----------

type BookingState = "requested" | "confirmed" | "declined" | "cancelled" | "blocked";
const STYLE = {
  wait: "bg-amber-100 text-amber-800", good: "bg-emerald-100 text-emerald-800", bad: "bg-red-100 text-red-700", off: "bg-slate-100 text-slate-600",
};

/** How a booking reads today: an unanswered request whose check-in has passed is expired, and a finished stay is completed. */
export function bookingLabel(b: { status: BookingState; checkIn: string; checkOut: string }, today: string): { key: string; label: string; style: string } {
  if (b.status === "requested") return b.checkIn < today ? { key: "expired", label: "Expired", style: STYLE.off } : { key: "requested", label: "Waiting for the host", style: STYLE.wait };
  if (b.status === "confirmed") {
    return b.checkOut < today ? { key: "completed", label: "Completed", style: STYLE.off }
      : b.checkIn <= today ? { key: "staying", label: "Staying now", style: STYLE.good } : { key: "confirmed", label: "Confirmed", style: STYLE.good };
  }
  if (b.status === "declined") return { key: "declined", label: "Declined", style: STYLE.bad };
  if (b.status === "blocked") return { key: "blocked", label: "Blocked", style: STYLE.off };
  return { key: "cancelled", label: "Cancelled", style: STYLE.off };
}

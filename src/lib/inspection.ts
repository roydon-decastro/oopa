import { z } from "zod";
import { addDays, clock, isIsoDate, shortDate, todayPH } from "./stay";
import type { Utility } from "./utilities";

// Move-in and move-out checklists, and move-out requests. Safe to import from client components.

export type InspectionKind = "move_in" | "move_out";
export const KIND_SLUG: Record<InspectionKind, string> = { move_in: "move-in", move_out: "move-out" };
export const KIND_LABEL: Record<InspectionKind, string> = { move_in: "Move-in checklist", move_out: "Move-out checklist" };
export const kindOf = (slug: string): InspectionKind | null => (slug === "move-in" ? "move_in" : slug === "move-out" ? "move_out" : null);
export const checklistPath = (applicationId: string, kind: InspectionKind) => `/applications/${applicationId}/checklist/${KIND_SLUG[kind]}`;

/** Photos of the meters are saved under these keys, next to the items' own keys. */
export const METER_KEY: Record<Utility, string> = { electricity: "meter-electricity", water: "meter-water" };

export const CONDITIONS = {
  good: { label: "Good", style: "bg-emerald-100 text-emerald-800" },
  worn: { label: "Worn", style: "bg-amber-100 text-amber-800" },
  broken: { label: "Broken", style: "bg-red-100 text-red-800" },
  missing: { label: "Missing", style: "bg-red-100 text-red-800" },
} as const;
export type Condition = keyof typeof CONDITIONS;
const RANK: Record<Condition, number> = { good: 0, worn: 1, broken: 2, missing: 3 };
/** In worse condition than when the renter moved in. */
export const isWorse = (before: Condition | "" | undefined, now: Condition | "") => !!before && !!now && RANK[now] > RANK[before];

export const MAX_ITEMS = 200;
export const MAX_ITEM_PHOTOS = 5;

const pesos = (what: string) => z.number({ message: `Enter a valid ${what}.` }).min(0, `The ${what} can't be negative.`).max(10_000_000, `That ${what} is too high.`);
const ItemKey = z.string().regex(/^[a-z0-9-]{1,60}$/);
const Item = z.object({
  key: ItemKey,
  room: z.string().trim().min(1, "Every room needs a name.").max(60, "Keep room names under 60 characters."),
  name: z.string().trim().min(1, "Every item needs a name.").max(80, "Keep item names under 80 characters."),
  /** Empty while the owner hasn't checked it yet. */
  condition: z.enum(["", "good", "worn", "broken", "missing"]),
  note: z.string().trim().max(500, "Keep each note under 500 characters."),
  /** Move-out only: the repair or replacement cost taken from the deposit. */
  costPhp: pesos("repair cost").nullable().default(null),
});
export type InspectionItem = z.infer<typeof Item>;
const Items = z.array(Item).max(MAX_ITEMS, `A checklist can have up to ${MAX_ITEMS} items.`)
  .refine((list) => new Set(list.map((i) => i.key)).size === list.length, "Two items have the same key. Reload the page and try again.");

const reading = z.number({ message: "Enter a valid meter reading." }).min(0, "A meter reading can't be negative.").max(9_999_999_999, "That meter reading is too high.").nullable();

const Settlement = z.object({
  /** The deposit the owner holds. Null leaves it out, e.g. when none was paid. */
  depositPhp: pesos("deposit").nullable(),
  deductions: z.array(z.object({
    label: z.string().trim().min(1, "Say what each deduction is for.").max(80, "Keep each deduction's name under 80 characters."),
    amountPhp: pesos("deduction amount"),
  })).max(30, "You can add up to 30 deductions."),
});
export type SettlementData = z.infer<typeof Settlement>;
export const settlementOf = (row: { settlement: unknown } | null | undefined): SettlementData | null => Settlement.safeParse(row?.settlement).data ?? null;

/** A repair can be charged when the item isn't in good condition and it wasn't already like that at move-in. */
export const isChargeable = (before: Condition | "" | undefined, now: Condition | "") => !!now && now !== "good" && (!before || isWorse(before, now));

/** What is taken from the deposit, and what's left to return (or still owed, when the deposit doesn't cover it). */
export function settle(items: Pick<InspectionItem, "name" | "room" | "costPhp">[], s: SettlementData | null) {
  const lines = [
    ...items.filter((i) => i.costPhp).map((i) => ({ label: `${i.name} (${i.room})`, amountPhp: i.costPhp! })),
    ...(s?.deductions ?? []).filter((d) => d.amountPhp > 0),
  ];
  const totalPhp = Math.round(lines.reduce((n, l) => n + l.amountPhp * 100, 0)) / 100;
  const depositPhp = s?.depositPhp ?? null;
  const left = Math.round(((depositPhp ?? 0) - totalPhp) * 100) / 100;
  return { lines, totalPhp, depositPhp, returnPhp: Math.max(0, left), owedPhp: Math.max(0, -left) };
}

export const InspectionInput = z.object({
  inspectedOn: z.string().refine(isIsoDate, "Choose the date of the check."),
  electricity: reading,
  water: reading,
  notes: z.string().trim().max(3000, "Keep the notes under 3,000 characters."),
  items: Items.min(1, "Add at least one item."),
  settlement: Settlement.nullable(),
});
export type InspectionInputData = z.infer<typeof InspectionInput>;

/** The items saved on a checklist. */
export const itemsOf = (row: { items: unknown } | null | undefined): InspectionItem[] => Items.safeParse(row?.items ?? []).data ?? [];

/** Items grouped by room, in the order the rooms first appear. */
export function byRoom<T extends { room: string }>(items: T[]): [string, T[]][] {
  const rooms = new Map<string, T[]>();
  for (const i of items) rooms.set(i.room, [...(rooms.get(i.room) ?? []), i]);
  return [...rooms];
}

type Unit = { type: string; bedrooms: number; bathrooms: number; furnishing: string | null; amenities: string[] };

/** The starting list for a unit, from its type, rooms and furnishing. The owner can add and remove items. */
export function defaultItems(p: Unit): InspectionItem[] {
  const room = (key: string, name: string, items: (string | false)[]): InspectionItem[] =>
    items.filter((i) => i !== false).map((i) => ({ key: `${key}-${i.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, room: name, name: i, condition: "", note: "", costPhp: null }));
  const many = (n: number, key: string, name: string, items: (string | false)[]) =>
    Array.from({ length: Math.min(n, 10) }, (_, i) => room(`${key}-${i + 1}`, n > 1 ? `${name} ${i + 1}` : name, items)).flat();
  const furnished = p.furnishing === "semi" || p.furnishing === "fully";
  const fully = p.furnishing === "fully";
  const aircon = p.amenities.includes("Air conditioning") && "Air conditioner";
  const surfaces = ["Walls and ceiling", "Floor", "Windows and screens", "Lights and switches", "Electrical outlets"];
  const bathroom = ["Door and lock", "Toilet and flush", "Sink and faucet", "Shower and drain", "Walls and floor tiles", "Light and switch", p.amenities.includes("Water heater") && "Water heater"];

  const entrance = room("entrance", "Entrance", ["Keys handed over", "Main door and lock"]);
  const system = room("utilities", "Water and electricity", ["Breaker panel", "Water supply and pipes"]);
  if (p.type === "commercial") {
    return [...entrance, ...room("main", "Main area", [...surfaces, "Shutter or storefront", aircon]), ...many(p.bathrooms, "bathroom", "Restroom", bathroom), ...system];
  }
  if (p.type === "bedspace" || p.type === "room") {
    return [
      ...entrance,
      ...room("room", "Room", [...surfaces, "Bed frame", "Mattress", "Cabinet or locker", aircon]),
      ...many(p.bathrooms, "bathroom", "Bathroom", bathroom), ...system,
    ];
  }
  return [
    ...entrance,
    ...room("living", p.bedrooms === 0 ? "Main room" : "Living and dining area", [...surfaces, aircon, fully && "Sofa", fully && "Dining table and chairs", fully && p.bedrooms === 0 && "Bed and mattress"]),
    ...room("kitchen", "Kitchen", ["Sink and faucet", "Countertop and cabinets", "Lights and outlets", furnished && "Stove", furnished && "Refrigerator"]),
    ...many(p.bedrooms, "bedroom", "Bedroom", ["Door and lock", ...surfaces, furnished && "Closet or cabinet", fully && "Bed and mattress"]),
    ...many(p.bathrooms, "bathroom", "Bathroom", bathroom),
    ...system,
  ];
}

/** Why a checklist can't be sent to the renter yet, or null when it's complete. */
export function notReady(d: InspectionInputData, needsReading: Record<Utility, boolean>): string | null {
  const unchecked = d.items.filter((i) => !i.condition);
  if (unchecked.length) return `${unchecked.length} item${unchecked.length === 1 ? " isn't" : "s aren't"} marked yet, starting with ${unchecked[0].name} (${unchecked[0].room}). Choose a condition, or remove what the unit doesn't have.`;
  for (const u of ["electricity", "water"] as const) {
    if (needsReading[u] && d[u] == null) return `Enter the ${u} meter reading. This unit's ${u} is sub-metered.`;
  }
  return null;
}

/** "Draft", "Sent", "Confirmed" or "Renter has a comment", for buttons and lists. */
export function inspectionStatus(i: { sentAt: Date | null; confirmedAt: Date | null; renterNote: string | null } | undefined): string | null {
  if (!i) return null;
  return !i.sentAt ? "draft" : i.confirmedAt ? "confirmed" : i.renterNote ? "renter disagrees" : "sent";
}

// ---------- Move-out requests ----------

/** Most lease contracts ask for this much notice, including Athom's default template. */
export const USUAL_NOTICE_DAYS = 30;

const slot = {
  inspectionDate: z.string().refine(isIsoDate, "Choose a date for the inspection."),
  inspectionTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time for the inspection."),
};
export const MoveOutInput = z.object({
  moveOutDate: z.string().refine(isIsoDate, "Choose the day you're moving out."),
  reason: z.string().trim().max(1000, "Keep your message under 1,000 characters."),
  ...slot,
});
export const ProposeInput = z.object({ ...slot, ownerNote: z.string().trim().max(1000, "Keep your message under 1,000 characters.") });

export function moveOutDateProblem(d: string): string | null {
  if (d < todayPH()) return "The move-out date can't be in the past.";
  if (d > addDays(todayPH(), 730)) return "Choose a move-out date within the next two years.";
  return null;
}

export function inspectionSlotProblem(date: string, time: string, moveOutDate: string): string | null {
  // Philippine time is always UTC+8.
  if (Date.parse(`${date}T${time}:00+08:00`) < Date.now()) return "Choose an inspection time that hasn't passed yet.";
  if (date > addDays(moveOutDate, 14)) return "Choose an inspection date no later than two weeks after the move-out date.";
  return null;
}

export const slotLabel = (m: { inspectionDate: string; inspectionTime: string }) => `${shortDate(m.inspectionDate)} at ${clock(m.inspectionTime)}`;

type MoveOutRow = { proposedByOwner: boolean; agreedAt: Date | null; cancelledAt: Date | null };
/** Who has to answer about the inspection time, or null when it's agreed or cancelled. */
export const waitingFor = (m: MoveOutRow): "owner" | "renter" | null => (m.cancelledAt || m.agreedAt ? null : m.proposedByOwner ? "renter" : "owner");

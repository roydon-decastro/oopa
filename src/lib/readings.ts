import "server-only";
import { and, desc, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { meterReading, user, type Building, type Property } from "@/db/schema";
import { billSettingsOf, extraCharges } from "./bill";
import { addDays } from "./stay";
import { charge, effectiveTerms, type Utility } from "./utilities";

export type ReadingUnit = Property & { building?: Building | null };

/**
 * The row for a new reading. Usage = this reading − the previous one; charge = usage × the unit's current rate,
 * plus the owner's extra charges.
 * A `starting` reading only sets the point the next one counts from: nothing used before it is charged.
 * `later` is the date of a reading already taken after this one. `ignoreId` is a reading this one replaces.
 */
export async function nextReading(u: ReadingUnit, utility: Utility, readingDate: string, reading: number, opts: { starting?: boolean; ignoreId?: string | null } = {}) {
  const others = and(eq(meterReading.propertyId, u.id), eq(meterReading.utility, utility), opts.ignoreId ? ne(meterReading.id, opts.ignoreId) : undefined);
  const later = await db.query.meterReading.findFirst({ where: and(others, gt(meterReading.readingDate, readingDate)) });
  if (later) return { later: later.readingDate };
  const prev = await db.query.meterReading.findFirst({ where: and(others, lt(meterReading.readingDate, readingDate)), orderBy: desc(meterReading.readingDate) });
  if (prev && reading < prev.reading) {
    return { error: `${reading} is lower than the previous reading (${prev.reading}). Check the meter, or delete the previous reading if the meter was replaced.` };
  }
  const from = opts.starting ? undefined : prev;
  const terms = effectiveTerms(u, u.building, utility);
  const consumption = from ? Math.round((reading - from.reading) * 100) / 100 : null;
  const amountPhp = consumption != null ? charge(consumption, terms) : null;
  const owner = amountPhp == null ? null : await db.query.user.findFirst({ where: eq(user.id, u.ownerId), columns: { billSettings: true } });
  const settings = billSettingsOf(owner?.billSettings);
  return {
    values: {
      propertyId: u.id, utility, readingDate, reading,
      previousReading: from?.reading ?? null, previousDate: from?.readingDate ?? null,
      consumption, ratePhp: terms.ratePhp, amountPhp,
      ...extraCharges(amountPhp ?? 0, settings[utility]), dueDate: amountPhp != null ? addDays(readingDate, settings.dueDays) : null,
    },
  };
}

/** Readings are kept in Utility bills for sub-metered units. A per-bed room's meter is shared, so one tenant's move can't restart it. */
export const isMetered = (u: ReadingUnit, utility: Utility) => u.bedsTotal == null && effectiveTerms(u, u.building, utility).billing === "submeter";

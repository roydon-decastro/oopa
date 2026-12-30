"use server";

import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { db } from "@/db";
import { booking, property } from "@/db/schema";
import { bookableUnit, isOverlapError, isUuid, takenDates } from "@/lib/booking";
import { sendEmail } from "@/lib/email";
import { formatPHP } from "@/lib/format";
import { manages, onOwnersSide, teamEmails } from "@/lib/manage";
import { requireOwner, requireUser } from "@/lib/session";
import {
  GuestForm, addDays, fillStayAgreement, isBnb, isIsoDate, nightsLabel, otherGuestNames, quoteFor, nightsBetween, shortDate, stayProblem, todayPH,
  type StayQuote,
} from "@/lib/stay";

export type BookingState = { error?: string; saved?: boolean } | undefined;

const dates = (b: { checkIn: string; checkOut: string }) => `${shortDate(b.checkIn)} to ${shortDate(b.checkOut)}`;

function revalidateBooking(b: { id?: string; propertyId: string }) {
  if (b.id) revalidatePath(`/bookings/${b.id}`);
  revalidatePath("/bookings");
  revalidatePath("/dashboard/bookings");
  revalidatePath(`/listings/${b.propertyId}`);
}

/** A guest signs the short-stay agreement and asks the host to confirm the dates. */
export async function requestBooking(propertyId: string, _prev: BookingState, formData: FormData): Promise<BookingState> {
  const { user } = await requireUser(`/listings/${propertyId}`);
  const p = await bookableUnit(propertyId);
  if (!p) return { error: "This place can't be booked right now." };
  if (p.ownerId === user.id) return { error: "This is your own listing. Use Bookings to block dates." };
  if (formData.get("version") !== p.version) return { error: "The host just changed the price or terms. Reload this page and check them before you book." };

  const stay = { checkIn: String(formData.get("checkIn") ?? ""), checkOut: String(formData.get("checkOut") ?? "") };
  const problem = stayProblem(stay, p.terms, await takenDates(p.id), { today: todayPH(), availableFrom: p.availableFrom });
  if (problem) return { error: problem };
  const guests = Number(formData.get("guests"));
  if (!Number.isInteger(guests) || guests < 1 || guests > p.terms.maxGuests) return { error: `This place allows up to ${p.terms.maxGuests} guest${p.terms.maxGuests === 1 ? "" : "s"}.` };

  const parsed = GuestForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const form = parsed.data;
  if (otherGuestNames(form).length !== guests - 1) {
    return { error: guests === 1 ? "You're booking for 1 guest, so leave the other guests blank." : `Write the name of each other guest, one per line (${guests - 1} for ${guests} guests).` };
  }
  if (formData.get("agree") !== "on") return { error: "Tick the box to agree to the short-stay agreement." };
  const signedName = String(formData.get("signedName") ?? "").trim();
  if (signedName.toLowerCase() !== form.fullName.toLowerCase()) return { error: "To sign, type your full name exactly as you wrote it above." };

  const mine = await db.query.booking.findFirst({
    where: and(eq(booking.propertyId, p.id), eq(booking.guestId, user.id), inArray(booking.status, ["requested", "confirmed"]),
      lt(booking.checkIn, stay.checkOut), gt(booking.checkOut, stay.checkIn)),
    columns: { id: true },
  });
  if (mine) return { error: "You already have a booking here for some of those nights. See My bookings." };

  const quote = quoteFor(nightsBetween(stay.checkIn, stay.checkOut), p.nightlyRatePhp, p.terms);
  const agreement = fillStayAgreement(p.template, { parties: p.parties, dates: stay, guests, terms: p.terms, quote, form });
  const [row] = await db.insert(booking).values({ propertyId: p.id, guestId: user.id, ...stay, guests, quote, form, agreement, signedName })
    .returning({ id: booking.id });
  revalidateBooking({ id: row.id, propertyId: p.id });
  after(async () => sendEmail({
    to: await teamEmails(p.id, user.id),
    subject: `Booking request: ${p.title}, ${dates(stay)}`,
    heading: `${form.fullName} wants to book ${p.title}`,
    lines: [
      `${dates(stay)} (${nightsLabel(quote.nights)}) · ${guests} guest${guests === 1 ? "" : "s"} · total ${formatPHP(quote.totalPhp)}`,
      "They've signed your short-stay agreement. The dates stay open to others until you confirm.",
    ],
    cta: { label: "Confirm or decline", path: `/bookings/${row.id}` },
  }));
  redirect(`/bookings/${row.id}?sent=1`);
}

async function hostBooking(id: string, userId: string) {
  if (!isUuid(id)) return null;
  const row = await db.query.booking.findFirst({
    where: eq(booking.id, id),
    with: { guest: { columns: { email: true } }, property: { columns: { ownerId: true, title: true, type: true }, with: { owner: { columns: { name: true, phone: true, email: true } } } } },
  });
  return row && await onOwnersSide(userId, { propertyId: row.propertyId, renterId: row.guestId }) ? row : null;
}

/** The host accepts: this also signs the agreement. The database refuses if the dates were taken in the meantime. */
export async function confirmBooking(id: string): Promise<BookingState> {
  const { user } = await requireOwner(`/bookings/${id}`);
  const row = await hostBooking(id, user.id);
  if (!row || row.status === "blocked") return { error: "Booking not found." };
  if (row.checkIn < todayPH()) return { error: "The check-in date has passed, so this can't be confirmed anymore." };
  if (!isBnb(row.property)) return { error: "This unit isn't a bed and breakfast anymore." };
  // A manager signs for the owner, who is the host in the agreement.
  const hostSignedName = row.property.ownerId === user.id ? user.name : `${user.name}, for ${row.property.owner.name}`;
  let done;
  try {
    done = await db.update(booking).set({ status: "confirmed", confirmedAt: new Date(), hostSignedName })
      .where(and(eq(booking.id, id), eq(booking.status, "requested"))).returning({ id: booking.id });
  } catch (e) {
    if (isOverlapError(e)) return { error: "Those dates are already booked or blocked. Decline this request, or free the dates first." };
    throw e;
  }
  revalidateBooking(row);
  if (!done.length) return { error: "This request was already answered or cancelled." };
  const q = row.quote as StayQuote;
  const { owner } = row.property;
  if (row.guest) {
    const to = row.guest.email;
    after(() => sendEmail({
      to,
      subject: `Booking confirmed: ${row.property.title}, ${dates(row)}`,
      heading: "Your stay is confirmed",
      lines: [
        `${row.property.title}, ${dates(row)} (${nightsLabel(q.nights)}).`,
        `Total: ${formatPHP(q.totalPhp)}${q.downPaymentPhp ? `, with ${formatPHP(q.downPaymentPhp)} down payment to pay now` : ""}${q.depositPhp ? `, plus a refundable deposit of ${formatPHP(q.depositPhp)}` : ""}. Arrange payment with your host, ${owner.name}: ${owner.phone || owner.email}.`,
        "Please confirm the host's identity before paying anything.",
      ],
      cta: { label: "View your booking and agreement", path: `/bookings/${id}` },
    }));
  }
  return { saved: true };
}

export async function declineBooking(id: string): Promise<BookingState> {
  const { user } = await requireOwner(`/bookings/${id}`);
  const row = await hostBooking(id, user.id);
  if (!row) return { error: "Booking not found." };
  const done = await db.update(booking).set({ status: "declined" })
    .where(and(eq(booking.id, id), eq(booking.status, "requested"))).returning({ id: booking.id });
  revalidateBooking(row);
  if (!done.length) return { error: "This request was already answered or cancelled." };
  if (row.guest) {
    const to = row.guest.email;
    after(() => sendEmail({
      to,
      subject: `Booking not accepted: ${row.property.title}`,
      heading: "The host couldn't take your booking",
      lines: [`Your request for ${row.property.title}, ${dates(row)}, wasn't accepted. You haven't been charged. Try other dates or another place.`],
      cta: { label: "Browse bed and breakfasts", path: "/listings?type=bnb" },
    }));
  }
  return { saved: true };
}

/** Either side cancels. Guests can cancel until check-in day; hosts until the stay ends. This frees the dates. */
export async function cancelBooking(id: string): Promise<BookingState> {
  const { user } = await requireUser(`/bookings/${id}`);
  if (!isUuid(id)) return { error: "Booking not found." };
  const row = await db.query.booking.findFirst({
    where: eq(booking.id, id),
    with: { guest: { columns: { email: true, name: true } }, property: { columns: { title: true } } },
  });
  const isHost = !!row && await onOwnersSide(user.id, { propertyId: row.propertyId, renterId: row.guestId });
  if (!row || (row.guestId !== user.id && !isHost)) return { error: "Booking not found." };
  const today = todayPH();
  if (isHost ? row.checkOut < today : row.checkIn < today) return { error: "This stay has already started or ended, so it can't be cancelled here." };
  const done = await db.update(booking).set({ status: "cancelled" })
    .where(and(eq(booking.id, id), inArray(booking.status, isHost ? ["confirmed"] : ["requested", "confirmed"]))).returning({ id: booking.id });
  revalidateBooking(row);
  if (!done.length) return { error: "This booking can't be cancelled anymore." };
  const to = isHost ? row.guest?.email : await teamEmails(row.propertyId, user.id);
  if (to) {
    after(() => sendEmail({
      to,
      subject: `Booking cancelled: ${row.property.title}, ${dates(row)}`,
      heading: isHost ? "The host cancelled your booking" : `${row.guest?.name ?? "The guest"} cancelled their booking`,
      lines: [
        `${row.property.title}, ${dates(row)}. The dates are open again.`,
        row.status !== "confirmed" ? "The booking wasn't confirmed yet, so nothing is owed."
          : isHost ? "If you've paid anything, the host must refund it. See clause 6 of your agreement, and contact the host."
          : "Check the cancellation terms in the agreement for any refund you owe.",
      ],
      cta: { label: "View the booking", path: `/bookings/${id}` },
    }));
  }
  return { saved: true };
}

/** The host closes dates: booked on another site, repairs, personal use. */
export async function blockDates(_prev: BookingState, formData: FormData): Promise<BookingState> {
  const { user } = await requireOwner("/dashboard/bookings");
  const propertyId = String(formData.get("propertyId") ?? "");
  const checkIn = String(formData.get("from") ?? "");
  const lastNight = String(formData.get("to") ?? "");
  if (!isUuid(propertyId)) return { error: "Choose a unit." };
  if (!isIsoDate(checkIn) || !isIsoDate(lastNight)) return { error: "Choose the first and last night to block." };
  if (lastNight < checkIn) return { error: "The last night can't be before the first." };
  if (checkIn < todayPH()) return { error: "Choose dates from today onwards." };
  if (nightsBetween(checkIn, lastNight) > 730) return { error: "Block up to two years at a time." };
  const p = await db.query.property.findFirst({ where: and(eq(property.id, propertyId), manages(user.id)), columns: { id: true, type: true } });
  if (!p || !isBnb(p)) return { error: "Choose one of your bed and breakfast units." };
  try {
    await db.insert(booking).values({
      propertyId, status: "blocked", checkIn, checkOut: addDays(lastNight, 1), note: String(formData.get("note") ?? "").trim().slice(0, 200) || null,
    });
  } catch (e) {
    if (isOverlapError(e)) return { error: "Some of those nights are already booked or blocked." };
    throw e;
  }
  revalidateBooking({ propertyId });
  return { saved: true };
}

export async function unblockDates(id: string): Promise<BookingState> {
  const { user } = await requireOwner("/dashboard/bookings");
  const row = await hostBooking(id, user.id);
  if (!row) return { error: "Not found." };
  await db.delete(booking).where(and(eq(booking.id, id), eq(booking.status, "blocked")));
  revalidateBooking(row);
  return { saved: true };
}

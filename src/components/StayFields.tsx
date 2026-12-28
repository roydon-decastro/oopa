import type { Property } from "@/db/schema";
import { stayTermsOf } from "@/lib/stay";

/** The listing form's price and rules for a bed and breakfast unit, in place of the monthly rent and lease terms. */
export default function StayFields({ initial: p }: { initial?: Property }) {
  const t = stayTermsOf({ stay: p?.stay ?? null });
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" name={name} {...props} />
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
  const peso = { type: "number", min: 0, step: "1" };
  return (
    <>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Price per night</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("nightlyRatePhp", "Price per night (₱)", { type: "number", min: 1, step: "1", required: true, defaultValue: p?.nightlyRatePhp ?? "", placeholder: "2500" })}
          {field("cleaningFeePhp", "Cleaning fee, charged once (₱)", { ...peso, defaultValue: t.cleaningFeePhp || "", placeholder: "0" })}
          {field("downPaymentPhp", "Down payment to hold the dates (₱)", { ...peso, defaultValue: t.downPaymentPhp || "", placeholder: "0" }, "Part of the total. Paid to you directly once you confirm.")}
          {field("depositPhp", "Refundable security deposit (₱)", { ...peso, defaultValue: t.depositPhp || "", placeholder: "0" })}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="breakfast" defaultChecked={t.breakfast} className="size-4 accent-emerald-700" /> Breakfast included
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="petsAllowed" defaultChecked={p?.petsAllowed} className="size-4 accent-emerald-700" /> Pets allowed
          </label>
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Stay rules</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("checkInTime", "Check-in from", { type: "time", required: true, defaultValue: t.checkInTime })}
          {field("checkOutTime", "Check-out by", { type: "time", required: true, defaultValue: t.checkOutTime })}
          {field("minNights", "Shortest stay (nights)", { type: "number", min: 1, max: 90, required: true, defaultValue: t.minNights })}
          {field("maxNights", "Longest stay (nights)", { type: "number", min: 1, max: 90, required: true, defaultValue: t.maxNights })}
          {field("maxGuests", "Most guests, including children", { type: "number", min: 1, max: 50, required: true, defaultValue: t.maxGuests })}
          {field("freeCancelDays", "Free cancellation until (days before check-in)", { type: "number", min: 0, max: 60, defaultValue: t.freeCancelDays },
            "After that, you keep the down payment, or one night's price if there's none.")}
          {field("availableFrom", "Open for bookings from", { type: "date", defaultValue: p?.availableFrom ?? "" })}
          <label className="block sm:col-span-2">
            <span className="label">House rules (one per line)</span>
            <textarea className="input min-h-28" name="stayHouseRules" maxLength={5000} defaultValue={t.houseRules}
              placeholder={"Quiet hours from 10 PM to 7 AM.\nNo shoes inside.\nTurn off the air conditioning when you go out."} />
          </label>
          <p className="text-xs text-slate-500 sm:col-span-2">
            Guests sign your <a href="/dashboard/contract-template?type=bnb" className="text-emerald-700 underline">short-stay agreement</a>, filled in with these prices and rules.
            Check that your building allows short stays, and that you have the business permits and tax registration your city requires.
          </p>
        </div>
      </fieldset>
    </>
  );
}

"use client";

import { useActionState, useState } from "react";
import { requestBooking, type BookingState } from "@/app/bookings/actions";
import { fillStayAgreement, type GuestFormData, type StayParties, type StayQuote, type StayTermsData, type Taken } from "@/lib/stay";
import ContractText from "./ContractText";

type Props = {
  propertyId: string; dates: Taken; guests: number; version: string; template: string; parties: StayParties; terms: StayTermsData; quote: StayQuote;
  defaults: { fullName: string; contactNumber: string };
};

/** The guest's details, with the agreement filled in as they type, so they read exactly what they sign. */
export default function BookingForm({ propertyId, dates, guests, version, template, parties, terms, quote, defaults }: Props) {
  const [state, action, pending] = useActionState<BookingState, FormData>(requestBooking.bind(null, propertyId), undefined);
  const [f, setF] = useState<GuestFormData>({ ...defaults, address: "", idType: "", idNumber: "", otherGuests: "", arrival: "", message: "" });
  const [signedName, setSignedName] = useState("");
  const [agree, setAgree] = useState(false);
  const field = (k: keyof GuestFormData, label: string, o: { required?: boolean; wide?: boolean; placeholder?: string } = {}) => (
    <label className={`block ${o.wide ? "sm:col-span-2" : ""}`}>
      <span className="label">{label}</span>
      <input className="input" name={k} required={o.required} placeholder={o.placeholder} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <form action={action} className="space-y-8">
      <input type="hidden" name="checkIn" value={dates.checkIn} />
      <input type="hidden" name="checkOut" value={dates.checkOut} />
      <input type="hidden" name="guests" value={guests} />
      <input type="hidden" name="version" value={version} />

      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Your details</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("fullName", "Full name", { required: true })}
          {field("contactNumber", "Contact number", { required: true, placeholder: "e.g. 0917 123 4567" })}
          {field("address", "Home address", { required: true, wide: true })}
          {field("idType", "Valid ID type", { required: true, placeholder: "e.g. Driver's license, passport" })}
          {field("idNumber", "ID number", { required: true })}
          {guests > 1 && (
            <label className="block sm:col-span-2">
              <span className="label">{guests === 2 ? "Name of the other guest." : `Names of the other ${guests - 1} guests, one per line.`} Add the age of any child.</span>
              <textarea className="input min-h-20" name="otherGuests" required value={f.otherGuests} onChange={(e) => setF({ ...f, otherGuests: e.target.value })} />
            </label>
          )}
          {field("arrival", "Expected arrival time (optional)", { placeholder: "e.g. around 4 PM" })}
          {field("message", "Message to the host (optional)")}
        </div>
        <p className="mt-2 text-xs text-slate-500">Only this host sees your details. Bring the ID to check-in.</p>
      </fieldset>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Short-stay agreement</h2>
        <div className="max-h-[28rem] overflow-y-auto rounded-xl border border-slate-300 p-5" tabIndex={0} role="region" aria-label="Short-stay agreement">
          <ContractText body={fillStayAgreement(template, { parties, dates, guests, terms, quote, form: f })} />
        </div>
      </section>

      <section className="rounded-xl border border-slate-300 p-5">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="agree" required checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-emerald-700" />
          <span>I&apos;ve read the short-stay agreement and house rules and I agree to them. My details above are true.</span>
        </label>
        <label className="mt-4 block max-w-md">
          <span className="label">Signature (type your full name)</span>
          <input className="input font-serif italic" name="signedName" required autoComplete="off" value={signedName} onChange={(e) => setSignedName(e.target.value)} />
        </label>
      </section>

      {state?.error && <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{state.error}</p>}
      <div>
        <button className="btn" disabled={pending}>{pending ? "Sending…" : "Sign and send booking request"}</button>
        <p className="mt-2 text-xs text-slate-500">Nothing is charged on Oopa. The booking and the agreement take effect only when the host confirms.</p>
      </div>
    </form>
  );
}

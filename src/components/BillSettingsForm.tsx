"use client";

import { startTransition, useActionState } from "react";
import { saveBillSettings, type BillSettingsState } from "@/app/bills/actions";
import { MAX_ACCOUNTS, type BillSettingsData } from "@/lib/bill";
import type { Utility } from "@/lib/utilities";

const EXTRAS = [["maintenancePct", "Maintenance service charge"], ["environmentalPct", "Environmental charge"], ["vatPct", "VAT"]] as const;

export default function BillSettingsForm({ initial: s, contact }: { initial: BillSettingsData; contact: string }) {
  const [state, action, pending] = useActionState<BillSettingsState, FormData>(saveBillSettings, undefined);
  const extras = (u: Utility, label: string) => (
    <div className="rounded-lg border border-slate-200 p-4">
      <p className="font-medium">{label}</p>
      {EXTRAS.map(([k, name]) => (
        <label key={k} className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span>{name}</span>
          <span className="flex items-center gap-1"><input className="input w-24" name={`${u}_${k}`} type="number" min={0} max={100} step="0.01" defaultValue={s[u][k]} aria-label={`${name}, ${u} (%)`} /> %</span>
        </label>
      ))}
    </div>
  );
  return (
    // onSubmit instead of action={}: React clears an uncontrolled form after an action, which would lose the answers on an error.
    <form className="mt-8 space-y-10" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <fieldset>
        <legend className="text-lg font-semibold">Where to pay</legend>
        <p className="mb-3 text-sm text-slate-600">Printed on every bill. Leave a row blank if you don&apos;t need it.</p>
        <div className="space-y-2">
          {Array.from({ length: MAX_ACCOUNTS }, (_, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-3">
              <input className="input" name={`bank${i}`} maxLength={40} defaultValue={s.accounts[i]?.bank} aria-label={`Account ${i + 1} bank or e-wallet`} placeholder="GCash, BDO, BPI…" />
              <input className="input" name={`number${i}`} maxLength={40} defaultValue={s.accounts[i]?.number} aria-label={`Account ${i + 1} number`} placeholder="Account number" />
              <input className="input" name={`name${i}`} maxLength={80} defaultValue={s.accounts[i]?.name} aria-label={`Account ${i + 1} name`} placeholder="Account name" />
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-lg font-semibold">Due date and extra charges</legend>
        <p className="mb-3 text-sm text-slate-600">These apply to readings you save from now on. Bills already made don&apos;t change.</p>
        <label className="flex items-center gap-2 text-sm">Due <input className="input w-20" name="dueDays" type="number" min={0} max={60} step={1} required defaultValue={s.dueDays} aria-label="Days to pay" /> days after the reading</label>
        <p className="mb-2 mt-4 text-sm text-slate-600">Each is a percentage of the usage charge. VAT is worked out on the usage charge plus the other two.</p>
        <div className="grid gap-4 sm:grid-cols-2">{extras("electricity", "⚡ Electricity")}{extras("water", "💧 Water")}</div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-3 text-lg font-semibold">At the bottom of the bill</legend>
        <label className="block">
          <span className="label">Late payment reminder, in red</span>
          <input className="input" name="warning" maxLength={300} defaultValue={s.warning} placeholder="e.g. Please pay on or before the due date to avoid a penalty." />
        </label>
        <label className="block">
          <span className="label">Notes</span>
          <textarea className="input" name="notes" rows={5} maxLength={1500} defaultValue={s.notes} placeholder={"One note per line, e.g.\nWater tank cleaning: every 1st Saturday of the month."} />
        </label>
        {contact && <p className="text-sm text-slate-600">Your {contact} {contact.includes(" and ") ? "are" : "is"} added at the end for questions.</p>}
      </fieldset>
      {state?.error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
        {state?.saved && !pending && <span className="text-sm text-emerald-700">Saved.</span>}
      </div>
    </form>
  );
}

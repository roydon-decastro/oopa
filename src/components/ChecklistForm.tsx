"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addChecklistPhoto, saveChecklist } from "@/app/applications/checklist-actions";
import {
  CONDITIONS, MAX_ITEM_PHOTOS, METER_KEY, byRoom, isChargeable, isWorse, settle,
  type Condition, type InspectionItem, type InspectionKind, type SettlementData,
} from "@/lib/inspection";
import { billCharges, extraCharges, type ExtraRates } from "@/lib/bill";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { UNIT, UTILITY_LABEL, charge, formatPHP2, type Utility } from "@/lib/utilities";

type Photo = { id: string; itemKey: string; url: string };
export type MeterInfo = { meterNo: string | null; metered: boolean; hint: string | null; reading: number | null;
  /** What the final bill counts from, for sub-metered units. */
  bill: { from: number; ratePhp: number | null; minimumPhp: number | null; extras: ExtraRates } | null;
};

type Props = {
  applicationId: string;
  kind: InspectionKind;
  sent: boolean;
  renter: string;
  today: string;
  inspectedOn: string;
  notes: string;
  items: InspectionItem[];
  photos: Photo[];
  meters: Record<Utility, MeterInfo>;
  /** Move-out only: how each item was when the renter moved in. */
  settlement: SettlementData | null;
  before: Record<string, { condition: Condition | ""; note: string }>;
};

const PICK: Record<Condition, string> = {
  good: "peer-checked:border-emerald-600 peer-checked:bg-emerald-600 peer-checked:text-white",
  worn: "peer-checked:border-amber-500 peer-checked:bg-amber-500 peer-checked:text-white",
  broken: "peer-checked:border-red-600 peer-checked:bg-red-600 peer-checked:text-white",
  missing: "peer-checked:border-red-600 peer-checked:bg-red-600 peer-checked:text-white",
};

export default function ChecklistForm(p: Props) {
  const [items, setItems] = useState(p.items);
  const [photos, setPhotos] = useState(p.photos);
  const [removed, setRemoved] = useState<string[]>([]);
  const [date, setDate] = useState(p.inspectedOn);
  const [readings, setReadings] = useState({ electricity: String(p.meters.electricity.reading ?? ""), water: String(p.meters.water.reading ?? "") });
  const [notes, setNotes] = useState(p.notes);
  const [deposit, setDeposit] = useState(String(p.settlement?.depositPhp ?? ""));
  const [deductions, setDeductions] = useState((p.settlement?.deductions ?? []).map((d, id) => ({ id, label: d.label, amount: String(d.amountPhp) })));
  const nextId = useRef(deductions.length);
  const [newRoom, setNewRoom] = useState("");
  const [uploading, setUploading] = useState(0);
  const [message, setMessage] = useState<{ error?: string; saved?: boolean }>({});
  const [pending, start] = useTransition();
  const dirty = useRef(false);

  // Warn before the tab is closed with unsaved answers.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const touched = () => { dirty.current = true; setMessage({}); };

  const change = (key: string, patch: Partial<InspectionItem>) => { touched(); setItems((l) => l.map((i) => (i.key === key ? { ...i, ...patch } : i))); };
  const markGood = (room?: string) => { touched(); setItems((l) => l.map((i) => (!i.condition && (!room || i.room === room) ? { ...i, condition: "good" } : i))); };
  const add = (room: string, name: string) => {
    if (!room.trim() || !name.trim()) return;
    touched();
    setItems((l) => {
      const item: InspectionItem = { key: `own-${crypto.randomUUID()}`, room: room.trim(), name: name.trim(), condition: "", note: "", costPhp: null };
      const last = l.map((i) => i.room).lastIndexOf(item.room);
      return last < 0 ? [...l, item] : [...l.slice(0, last + 1), item, ...l.slice(last + 1)];
    });
  };
  const photosOf = (key: string) => photos.filter((x) => x.itemKey === key && !removed.includes(x.id));

  async function upload(key: string, input: HTMLInputElement) {
    const room = MAX_ITEM_PHOTOS - photosOf(key).length;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    touched();
    setUploading((n) => n + 1);
    let error = files.length > room ? `Each item can have up to ${MAX_ITEM_PHOTOS} photos.` : "";
    try {
      for (const file of files.slice(0, room)) {
        const data = new FormData();
        data.set("photo", await shrinkPhoto(file));
        const res = await addChecklistPhoto(p.applicationId, p.kind, key, data);
        if ("error" in res) error = res.error;
        else setPhotos((l) => [...l, res.photo]);
      }
    } catch {
      error = "A photo didn't upload. Check your connection and add it again.";
    }
    setUploading((n) => n - 1);
    if (error) setMessage({ error });
  }

  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const chargeable = (i: InspectionItem) => p.kind === "move_out" && isChargeable(p.before[i.key]?.condition, i.condition);
  const setDeduction = (id: number, patch: { label?: string; amount?: string }) => { touched(); setDeductions((l) => l.map((d) => (d.id === id ? { ...d, ...patch } : d))); };
  const addDeduction = (label: string, amount = "") => { touched(); setDeductions((l) => [...l, { id: nextId.current++, label, amount }]); };
  const addBill = (u: Utility) => {
    const { bill } = p.meters[u];
    const used = bill && readings[u].trim() !== "" ? Math.round((Number(readings[u]) - bill.from) * 100) / 100 : -1;
    const amount = bill && used >= 0 ? charge(used, bill) : null;
    addDeduction(`Final ${u} bill`, bill && amount != null ? String(billCharges({ amountPhp: amount, ...extraCharges(amount, bill.extras) })) : "");
  };
  const money = settle(items.map((i) => ({ ...i, costPhp: chargeable(i) ? i.costPhp : null })), {
    depositPhp: num(deposit), deductions: deductions.map((d) => ({ label: d.label, amountPhp: num(d.amount) ?? 0 })),
  });

  const save = (send: boolean) => start(async () => {
    setMessage({});
    const rows = deductions.filter((d) => d.label.trim() || d.amount.trim());
    if (rows.some((d) => !d.amount.trim())) return setMessage({ error: "Enter an amount for each deduction, or remove it." });
    const settlement = p.settlement && { depositPhp: num(deposit), deductions: rows.map((d) => ({ label: d.label, amountPhp: Number(d.amount) })) };
    const wasDirty = dirty.current;
    dirty.current = false; // sending leaves this page
    try {
      const res = await saveChecklist(p.applicationId, p.kind, {
        inspectedOn: date, electricity: num(readings.electricity), water: num(readings.water), notes, items, settlement,
      }, removed, send);
      if (res?.error) dirty.current = wasDirty;
      setMessage(res ?? {});
    } catch (e) {
      // A redirect after sending also arrives here, and Next.js has to handle it.
      if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_REDIRECT")) throw e;
      dirty.current = wasDirty;
      setMessage({ error: "Couldn't save. Check your connection and try again." });
    }
  });

  const left = items.filter((i) => !i.condition).length;
  const photoStrip = (key: string, label: string) => (
    <div className="flex flex-wrap items-center gap-2">
      {photosOf(key).map((x, n) => (
        <span key={x.id} className="relative">
          <a href={x.url} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={x.url} alt={`${label}, photo ${n + 1}`} className="size-16 rounded-md object-cover" />
          </a>
          <button type="button" aria-label={`Remove photo ${n + 1} of ${label}`} onClick={() => { touched(); setRemoved((r) => [...r, x.id]); }}
            className="absolute -right-1.5 -top-1.5 size-6 rounded-full border border-slate-300 bg-white text-xs leading-none text-slate-700 hover:text-red-700">✕</button>
        </span>
      ))}
      {photosOf(key).length < MAX_ITEM_PHOTOS && (
        <label className="cursor-pointer rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-600 focus-within:border-emerald-600 hover:border-emerald-600 hover:text-emerald-700">
          + Photo
          <input type="file" className="sr-only" aria-label={`Add photos of ${label}`} multiple accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={(e) => upload(key, e.currentTarget)} />
        </label>
      )}
    </div>
  );

  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-xl border border-slate-200 p-5">
        <h2 className="text-xl font-semibold">Date and meter readings</h2>
        <label className="mt-4 block max-w-56"><span className="label">Date of the check</span>
          <input className="input" type="date" max={p.today} required value={date} onChange={(e) => { touched(); setDate(e.target.value); }} /></label>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {(["electricity", "water"] as const).map((u) => (
            <div key={u}>
              <label className="block"><span className="label">{u === "electricity" ? "⚡" : "💧"} {UTILITY_LABEL[u]} reading ({UNIT[u]}){p.meters[u].metered ? "" : ", if there's a meter"}</span>
                <input className="input" type="number" min={0} step="0.01" inputMode="decimal" value={readings[u]}
                  onChange={(e) => { touched(); setReadings((r) => ({ ...r, [u]: e.target.value })); }} /></label>
              <p className="mb-2 mt-1 text-xs text-slate-500">{[p.meters[u].meterNo && `Meter ${p.meters[u].meterNo}`, p.meters[u].hint].filter(Boolean).join(" · ")}</p>
              {photoStrip(METER_KEY[u], `the ${u} meter`)}
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{left ? `${left} of ${items.length} items left to mark.` : `All ${items.length} items are marked.`} Remove anything the unit doesn&apos;t have.</p>
        {left > 0 && <button type="button" className="btn-outline px-3 py-1.5 text-sm" onClick={() => markGood()}>Mark the rest as good</button>}
      </div>

      {byRoom(items).map(([room, list]) => (
        <section key={room} aria-label={room} className="rounded-xl border border-slate-200">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <h2 className="font-semibold">{room}</h2>
            {list.some((i) => !i.condition) && <button type="button" className="text-sm text-emerald-700 underline" onClick={() => markGood(room)}>All good here</button>}
          </div>
          <ul className="divide-y divide-slate-200">
            {list.map((i) => {
              const was = p.before[i.key];
              return (
                <li key={i.key} className="space-y-3 p-4">
                  <fieldset>
                    <legend className="sr-only">{i.name}, {room}</legend>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">{i.name}</p>
                        {was?.condition && (
                          <p className="text-xs text-slate-500">At move-in: {CONDITIONS[was.condition].label}{was.note && ` (${was.note})`}
                            {isWorse(was.condition, i.condition) && <strong className="text-red-700"> · worse now</strong>}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(Object.keys(CONDITIONS) as Condition[]).map((c) => (
                          <label key={c} className="cursor-pointer text-sm">
                            <input type="radio" className="peer sr-only" name={i.key} checked={i.condition === c} onChange={() => change(i.key, { condition: c })} />
                            <span className={`block rounded-md border border-slate-300 px-3 py-1.5 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600 peer-focus-visible:ring-offset-1 ${PICK[c]}`}>{CONDITIONS[c].label}</span>
                          </label>
                        ))}
                        <button type="button" aria-label={`Remove ${i.name} from ${room}`} title="Remove this item"
                          onClick={() => { touched(); setItems((l) => l.filter((x) => x.key !== i.key)); }} className="px-2 py-1.5 text-slate-500 hover:text-red-700">✕</button>
                      </div>
                    </div>
                  </fieldset>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input className="input text-sm" aria-label={`Note on ${i.name}, ${room}`} maxLength={500} value={i.note} onChange={(e) => change(i.key, { note: e.target.value })}
                      placeholder={i.condition === "" || i.condition === "good" ? "Note (optional)" : "What's wrong with it?"} />
                    {chargeable(i) && (
                      <input className="input text-sm sm:w-40 sm:shrink-0" type="number" min={0} step="0.01" inputMode="decimal" placeholder="Repair cost ₱"
                        aria-label={`Repair cost of ${i.name}, ${room}`} value={i.costPhp ?? ""} onChange={(e) => change(i.key, { costPhp: num(e.target.value) })} />
                    )}
                    <div className="shrink-0">{photoStrip(i.key, `${i.name}, ${room}`)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
          <AddItem room={room} onAdd={(name) => add(room, name)} />
        </section>
      ))}

      <div className="rounded-xl border border-dashed border-slate-300 p-4">
        <label className="block max-w-xs"><span className="label">Another room or area</span>
          <input className="input" maxLength={60} placeholder="e.g. Balcony" value={newRoom} onChange={(e) => setNewRoom(e.target.value)} /></label>
        {newRoom.trim() && <AddItem room={newRoom.trim()} onAdd={(name) => { add(newRoom, name); setNewRoom(""); }} />}
      </div>

      {p.settlement && (
        <section className="rounded-xl border border-slate-200 p-5">
          <h2 className="text-xl font-semibold">Deposit</h2>
          <p className="mt-1 text-sm text-slate-600">Enter repair costs on the items above that got worse. Leave normal wear without a cost. Add anything else that&apos;s unpaid here.</p>
          <label className="mt-4 block max-w-56"><span className="label">Deposit you&apos;re holding (₱)</span>
            <input className="input" type="number" min={0} step="0.01" inputMode="decimal" value={deposit} onChange={(e) => { touched(); setDeposit(e.target.value); }} /></label>
          <p className="mt-1 text-xs text-slate-500">Filled in from the lease. Change it if the renter paid a different amount, or clear it if there was none.</p>

          <p className="mt-5 font-medium">Other deductions</p>
          <ul className="mt-2 space-y-2">
            {deductions.map((d, n) => (
              <li key={d.id} className="flex items-center gap-2">
                <input className="input min-w-0 text-sm" aria-label={`Deduction ${n + 1}`} placeholder="What it's for" maxLength={80} value={d.label} onChange={(e) => setDeduction(d.id, { label: e.target.value })} />
                <input className="input w-32 shrink-0 text-sm" aria-label={`Amount of deduction ${n + 1}`} type="number" min={0} step="0.01" inputMode="decimal" placeholder="₱" value={d.amount} onChange={(e) => setDeduction(d.id, { amount: e.target.value })} />
                <button type="button" aria-label={`Remove deduction ${n + 1}`} className="px-2 py-1.5 text-slate-500 hover:text-red-700" onClick={() => { touched(); setDeductions((l) => l.filter((x) => x.id !== d.id)); }}>✕</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <button type="button" className="btn-outline px-3 py-1.5" onClick={() => addDeduction("Unpaid rent")}>+ Unpaid rent</button>
            <button type="button" className="btn-outline px-3 py-1.5" onClick={() => addBill("electricity")}>+ Electricity bill</button>
            <button type="button" className="btn-outline px-3 py-1.5" onClick={() => addBill("water")}>+ Water bill</button>
            <button type="button" className="btn-outline px-3 py-1.5" onClick={() => addDeduction("Cleaning")}>+ Cleaning</button>
            <button type="button" className="btn-outline px-3 py-1.5" onClick={() => addDeduction("")}>+ Something else</button>
          </div>

          <dl className="mt-5 space-y-1 border-t border-slate-200 pt-4" aria-live="polite">
            <div className="flex justify-between gap-3 text-sm"><dt>Total deductions</dt><dd>{formatPHP2(money.totalPhp)}</dd></div>
            {money.depositPhp != null && <div className="flex justify-between gap-3 text-lg font-bold"><dt>To return to {p.renter}</dt><dd>{formatPHP2(money.returnPhp)}</dd></div>}
            {money.depositPhp != null && money.owedPhp > 0 && <div className="flex justify-between gap-3 font-medium text-red-700"><dt>Still owed by {p.renter}</dt><dd>{formatPHP2(money.owedPhp)}</dd></div>}
          </dl>
        </section>
      )}

      <label className="block"><span className="label">Other notes</span>
        <textarea className="input" rows={4} maxLength={3000} value={notes} onChange={(e) => { touched(); setNotes(e.target.value); }}
          placeholder={p.kind === "move_in" ? "e.g. 2 door keys and 1 gate key given. Repainting is scheduled for next week." : "e.g. 2 door keys returned. The bedroom screen will be replaced."} /></label>

      <div className="space-y-3">
        {message.error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{message.error}</p>}
        {message.saved && <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Draft saved. {p.renter} can&apos;t see it until you send it.</p>}
        <div className="flex flex-wrap gap-2">
          {!p.sent && <button type="button" className="btn-outline" disabled={pending || uploading > 0} onClick={() => save(false)}>Save draft</button>}
          <button type="button" className="btn" disabled={pending || uploading > 0} onClick={() => save(true)}>
            {pending ? "Saving…" : uploading ? "Uploading photos…" : p.sent ? "Save and send changes" : `Send to ${p.renter}`}
          </button>
        </div>
        {p.sent && <p className="text-sm text-slate-600">{p.renter} already has this checklist. Saving emails them the changes and asks them to confirm it again.</p>}
      </div>
    </div>
  );
}

function AddItem({ room, onAdd }: { room: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  const submit = () => { onAdd(name); setName(""); };
  return (
    <div className="flex gap-2 p-4">
      <input className="input max-w-xs text-sm" aria-label={`Add an item to ${room}`} placeholder="Add an item, e.g. Curtains" maxLength={80} value={name}
        onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
      <button type="button" className="btn-outline px-3 py-1.5 text-sm" disabled={!name.trim()} onClick={submit}>Add</button>
    </div>
  );
}

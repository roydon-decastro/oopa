"use client";

import { useSyncExternalStore } from "react";
import Heart from "./Heart";

// Hearts tapped since the page was opened. They win over what the server sent, so a place shows the same heart
// everywhere, also on a page the browser kept from before the tap.
const changed = new Map<string, boolean>();
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const set = (id: string, on: boolean) => { changed.set(id, on); listeners.forEach((f) => f()); };

// One request at a time: each one rewrites the whole list, so two at once would lose a heart.
let queue: Promise<unknown> = Promise.resolve();

function toggle(id: string, on: boolean) {
  set(id, on);
  queue = queue.then(async () => {
    const res = await fetch(`/api/saved/${id}`, { method: on ? "PUT" : "DELETE" }).catch(() => null);
    if (res?.ok) return;
    set(id, !on);
    alert(res?.status === 409 ? await res.text() : "That didn\u2019t save. Check your connection and try again.");
  });
}

export default function SaveButton({ id, title, saved, className = "" }: { id: string; title: string; saved: boolean; className?: string }) {
  const on = useSyncExternalStore(subscribe, () => changed.get(id) ?? saved, () => saved);
  return (
    <button type="button" aria-pressed={on} aria-label={`Save ${title}`} title={on ? "Remove from saved places" : "Save this place"} onClick={() => toggle(id, !on)}
      className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-slate-900 shadow-sm hover:bg-slate-100 ${className}`}>
      <Heart filled={on} className="size-5" />
    </button>
  );
}

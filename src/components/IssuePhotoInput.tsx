"use client";

import { useState } from "react";
import { MAX_ISSUE_PHOTOS } from "@/lib/issue";
import { shrinkPhoto } from "@/lib/shrink-photo";

/** Photo picker for issues and replies. `onBusy` is true while photos are being prepared. */
export default function IssuePhotoInput({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState("");

  async function pick(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    previews.forEach((p) => URL.revokeObjectURL(p));
    setPreviews([]);
    setError("");
    if (files.length > MAX_ISSUE_PHOTOS) {
      input.value = "";
      setError(`Choose up to ${MAX_ISSUE_PHOTOS} photos.`);
      return;
    }
    if (!files.length) return;
    onBusy(true);
    const small = await Promise.all(files.map(shrinkPhoto));
    const list = new DataTransfer();
    small.forEach((f) => list.items.add(f));
    input.files = list.files;
    setPreviews(small.map((f) => URL.createObjectURL(f)));
    onBusy(false);
  }

  return (
    <div>
      <label>
        <span className="label">Photos (optional)</span>
        <input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => pick(e.currentTarget)}
          className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-4 file:py-2 file:text-emerald-800" />
      </label>
      <p className="mt-1 text-xs text-slate-500">Up to {MAX_ISSUE_PHOTOS} photos.</p>
      {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      {previews.length > 0 && (
        <div className="mt-3 grid grid-cols-5 gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {previews.map((src) => <img key={src} src={src} alt="" className="aspect-square w-full rounded-md object-cover" />)}
        </div>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { setIssueStatus } from "@/app/issues/actions";
import type { IssueStatus } from "@/lib/issue";

const LABEL: Record<IssueStatus, string> = { open: "Reopen", in_progress: "Mark in progress", resolved: "Mark as resolved" };

export default function IssueStatusButtons({ id, options }: { id: string; options: IssueStatus[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="text-sm">
      <div className="flex flex-wrap gap-2">
        {options.map((s) => (
          <button key={s} type="button" className={`${s === "resolved" ? "btn" : "btn-outline"} px-3 py-1.5`} disabled={pending}
            onClick={() => start(async () => { setError((await setIssueStatus(id, s))?.error ?? ""); })}>{LABEL[s]}</button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 rounded-md bg-red-50 px-3 py-2 text-red-700">{error}</p>}
    </div>
  );
}

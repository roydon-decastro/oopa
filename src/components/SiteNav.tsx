"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import LogoutButton from "./LogoutButton";

export type NavLink = { href: string; label: string };

/** The page links and account links. On small screens they fold behind a Menu button. */
export default function SiteNav({ links, name, admin }: { links: NavLink[]; name: string | null; admin: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  // The most specific link wins, so /dashboard/bills marks "Bills" and not "My listings".
  const current = links.map((l) => l.href).filter((h) => path === h || path.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];

  return (
    <>
      <button type="button" className="btn-outline px-3 py-1.5 text-sm lg:hidden" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Menu"}
      </button>
      <div id="site-menu" className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 pt-3 text-[0.9375rem] lg:flex lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:gap-6 lg:pt-0`}>
        {links.map((l) => (
          <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined}
            className="py-1.5 text-slate-600 underline-offset-8 hover:text-slate-900 aria-[current=page]:text-slate-900 aria-[current=page]:underline aria-[current=page]:decoration-emerald-700">
            {l.label}
          </Link>
        ))}
        <div className="mt-2 flex items-center gap-5 border-t border-slate-200 pt-3 lg:mt-0 lg:ml-auto lg:border-0 lg:pt-0">
          {admin && <Link href="/admin" className="text-slate-600 hover:text-slate-900">Admin</Link>}
          {name ? (
            <>
              <span className="text-slate-500">Hi, {name}</span>
              <LogoutButton />
            </>
          ) : (
            <Link href="/login" className="btn px-4 py-1.5">Log in</Link>
          )}
        </div>
      </div>
    </>
  );
}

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
      <button type="button" className="btn px-5 py-2 text-sm lg:hidden" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Menu"}
      </button>
      <div id="site-menu" className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 px-2 pt-3 pb-3 text-[0.9375rem] font-medium lg:flex lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:p-0`}>
        <div className="flex flex-col gap-1 lg:mx-auto lg:flex-row lg:gap-4 xl:gap-6">
        {links.map((l) => (
          <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined}
            className="py-1.5 whitespace-nowrap decoration-2 underline-offset-8 hover:underline aria-[current=page]:underline">
            {l.label}
          </Link>
        ))}
        </div>
        <div className="mt-2 flex items-center gap-5 whitespace-nowrap border-t border-slate-200 pt-3 lg:mt-0 lg:gap-3 lg:border-0 lg:pt-0 xl:gap-5">
          {admin && <Link href="/admin" className="hover:underline">Admin</Link>}
          {name ? (
            <>
              <span className="text-slate-500">Hi, {name}</span>
              <LogoutButton />
            </>
          ) : (
            <Link href="/login" className="btn px-6 py-2">Log in</Link>
          )}
        </div>
      </div>
    </>
  );
}

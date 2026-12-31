import type { Metadata } from "next";
import Link from "next/link";
// Fonts are bundled with the app, so nothing loads from Google or any other host.
import "@fontsource-variable/albert-sans";
import "@fontsource/zen-kaku-gothic-new/latin-300.css";
import "@fontsource/zen-kaku-gothic-new/latin-400.css";
import "@fontsource/zen-kaku-gothic-new/latin-500.css";
import "@fontsource/zen-kaku-gothic-new/latin-ext-300.css";
import "@fontsource/zen-kaku-gothic-new/latin-ext-400.css";
import "./globals.css";
import { getSession } from "@/lib/session";
import SiteNav, { type NavLink } from "@/components/SiteNav";
import { SITE_URL } from "@/lib/site";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Oopa: Apartments, condos and rooms for rent in the Philippines",
  description:
    "Find apartments, condos, houses, rooms and bedspaces for rent across the Philippines. See rent, advance, deposit and utility charges upfront, and apply online.",
  openGraph: { siteName: "Oopa", locale: "en_PH", type: "website" },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();
  const user = session?.user;
  const owner = user?.role === "owner";
  const links: NavLink[] = [
    { href: "/listings", label: "Browse rentals" },
    ...(owner ? [
      { href: "/dashboard", label: "My listings" },
      { href: "/dashboard/applications", label: "Applications" },
      { href: "/dashboard/bookings", label: "Bookings" },
      { href: "/dashboard/bills", label: "Bills" },
      { href: "/dashboard/issues", label: "Issues" },
    ] : user ? [
      { href: "/applications", label: "My applications" },
      { href: "/bills", label: "My bills" },
      { href: "/bookings", label: "My bookings" },
      { href: "/issues", label: "My issues" },
    ] : []),
    ...(owner ? [] : [{ href: "/owners", label: "List your property" }]),
  ];
  return (
    <html lang="en-PH">
      <body className="flex min-h-screen flex-col bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 print:hidden">
          <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-10 px-4 py-4">
            <Link href="/" className="font-display text-[1.625rem] leading-none font-medium tracking-[-0.02em] text-slate-900">Oopa</Link>
            <SiteNav links={links} name={user ? user.name.split(" ")[0] : null} admin={!!user && isAdmin(user.email)} />
          </nav>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="mt-28 border-t border-slate-200 print:hidden">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-10 gap-y-6 px-4 py-10 text-sm text-slate-600">
            <div>
              <p className="font-display text-2xl font-medium tracking-[-0.02em] text-slate-900">Oopa</p>
              <p className="mt-2">Rentals across the Philippines. © {new Date().getFullYear()}</p>
            </div>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-2">
              <Link href="/listings" className="hover:text-slate-900">Browse rentals</Link>
              <Link href="/owners" className="hover:text-slate-900">For owners</Link>
              <Link href="/terms" className="hover:text-slate-900">Terms</Link>
              <Link href="/privacy" className="hover:text-slate-900">Privacy</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}

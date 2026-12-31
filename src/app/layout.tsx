import type { Metadata } from "next";
import Link from "next/link";
// Fonts are bundled with the app, so nothing loads from Google or any other host.
import "@fontsource-variable/albert-sans";
import "@fontsource-variable/syne";
import "./globals.css";
import { getSession } from "@/lib/session";
import Logo from "@/components/Logo";
import SiteNav, { type NavLink } from "@/components/SiteNav";
import { SITE_URL } from "@/lib/site";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Athom: Apartments, condos and rooms for rent in the Philippines",
  description:
    "Find apartments, condos, houses, rooms and bedspaces for rent across the Philippines. See rent, advance, deposit and utility charges upfront, and apply online.",
  openGraph: { siteName: "Athom", locale: "en_PH", type: "website" },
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
      { href: "/owners/guide", label: "Guide" },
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
        <header className="px-3 pt-3 print:hidden sm:px-4 sm:pt-4">
          <nav aria-label="Main" className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-8 rounded-[1.875rem] bg-white py-2 pr-2 pl-3">
            <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold text-slate-900"><Logo className="size-10" />Athom</Link>
            <SiteNav links={links} name={user ? user.name.split(" ")[0] : null} admin={!!user && isAdmin(user.email)} />
          </nav>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="px-3 pt-24 pb-3 print:hidden sm:px-4 sm:pb-4">
          <div className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-10 gap-y-6 rounded-[2rem] bg-white px-6 py-8 text-sm sm:px-9">
            <div className="flex items-center gap-3">
              <Logo className="size-10" />
              <div>
                <p className="text-lg leading-tight font-semibold">Athom</p>
                <p className="text-slate-500">Rentals across the Philippines. © {new Date().getFullYear()}</p>
              </div>
            </div>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-2 font-medium">
              <Link href="/listings" className="hover:underline">Browse rentals</Link>
              <Link href="/owners" className="hover:underline">For owners</Link>
              <Link href="/owners/guide" className="hover:underline">Owner guide</Link>
              <Link href="/terms" className="hover:underline">Terms</Link>
              <Link href="/privacy" className="hover:underline">Privacy</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}

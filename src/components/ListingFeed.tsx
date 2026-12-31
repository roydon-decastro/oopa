"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { moreListings } from "@/app/listings/actions";
import type { Search } from "@/lib/listing-search";

export type FeedItem = { id: string; card: ReactNode };
type Feed = { items: FeedItem[]; page: number; pages: number };

// What was already loaded, so going back from a listing returns to the same spot in the list.
let kept: { key: string; feed: Feed } | null = null;

/** The cards, and more of them as the visitor scrolls. Without JavaScript the button is a link to the next page. */
export default function ListingFeed({ feedKey, search, first, page, pages, nextHref }: {
  feedKey: string; search: Search; first: FeedItem[]; page: number; pages: number; nextHref: string;
}) {
  const [feed, setFeed] = useState<Feed>(() => (kept?.key === feedKey ? kept.feed : { items: first, page, pages }));
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const busy = useRef(false);
  const more = useRef<HTMLDivElement>(null);
  const hasMore = feed.page < feed.pages;

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState("loading");
    try {
      const next = await moreListings(search, feed.page + 1);
      // A place posted meanwhile pushes the others down a page, so one may come twice.
      const have = new Set(feed.items.map((i) => i.id));
      const now = { items: [...feed.items, ...next.items.filter((i) => !have.has(i.id))], page: feed.page + 1, pages: next.pages };
      kept = { key: feedKey, feed: now };
      setFeed(now);
      setState("idle");
    } catch {
      setState("failed"); // wait for a tap, so a lost connection isn't retried in a loop
    } finally {
      busy.current = false;
    }
  }, [feed, feedKey, search]);

  useEffect(() => {
    if (!hasMore || state !== "idle" || !more.current) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) load(); }, { rootMargin: "800px" });
    o.observe(more.current);
    return () => o.disconnect();
  }, [hasMore, state, load]);

  return (
    <>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {feed.items.map((i) => <div key={i.id} className="grid">{i.card}</div>)}
      </div>
      {hasMore && (
        <div ref={more} className="mt-10 flex flex-col items-center gap-3 text-sm text-slate-600">
          {state === "failed" && <p role="alert">Couldn&rsquo;t load more places. Check your connection.</p>}
          {state === "loading" ? <p role="status">Loading more places…</p> : (
            <Link className="btn-outline" prefetch={false} href={nextHref} onClick={(e) => { e.preventDefault(); load(); }}>
              {state === "failed" ? "Try again" : "Show more places"}
            </Link>
          )}
        </div>
      )}
    </>
  );
}

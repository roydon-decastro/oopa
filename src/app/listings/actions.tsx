"use server";

import type { FeedItem } from "@/components/ListingFeed";
import PropertyCard from "@/components/PropertyCard";
import { cleanSearch, pageNumber, searchListings, type Search } from "@/lib/listing-search";
import { savedIds } from "@/lib/saved";

/** The next cards for the list on /listings. */
export async function moreListings(search: Search, page: number): Promise<{ items: FeedItem[]; pages: number }> {
  const saved = await savedIds();
  const { rows, pages } = await searchListings(cleanSearch(search ?? {}), pageNumber(page), saved);
  return { items: rows.map((p) => ({ id: p.id, card: <PropertyCard p={p} saved={saved.includes(p.id)} /> })), pages };
}

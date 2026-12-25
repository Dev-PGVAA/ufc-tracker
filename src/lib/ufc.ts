import type { LoadOptions, LoadResult, MmaEvent } from "@/types";
import { fetchViaProxy, loadScrapedEvents, mapLimit } from "@/lib/scrape";
import { UFC_ORIGIN, englishUrl, parseEventsListing, parseUfcEventPage } from "@/lib/ufc-parse";

const CACHE_KEY = "ufc-tracker:events:v8";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CONCURRENCY = 5;

async function fetchLive(options?: LoadOptions): Promise<LoadResult> {
  const fetchOpts = { force: options?.force };
  const listing = parseEventsListing(
    await fetchViaProxy(englishUrl(`${UFC_ORIGIN}/events`), fetchOpts)
  );
  if (!listing.length) throw new Error("UFC listing parsed empty");
  let failed = false;
  const pages = await mapLimit(listing, CONCURRENCY, async (entry) => {
    try {
      return parseUfcEventPage(
        await fetchViaProxy(englishUrl(entry.url), fetchOpts),
        entry.url,
        entry
      );
    } catch {
      failed = true;
      return null;
    }
  });
  return {
    events: pages.filter((event): event is MmaEvent => event !== null),
    // Unannounced placeholder pages legitimately parse as null; only network/proxy
    // errors should mark the scrape incomplete and skip caching.
    stale: failed,
  };
}

export function loadUfcEvents(options?: LoadOptions): Promise<LoadResult> {
  return loadScrapedEvents(CACHE_KEY, "/ufc-events.json", CACHE_TTL_MS, fetchLive, options);
}

import type { LoadResult, MmaEvent } from "@/types";
import {
  fetchViaProxy,
  fetchSnapshot,
  readEventsCache,
  writeEventsCache,
} from "@/lib/scrape";
// Extensionless so TS picks up ufc-parse.d.ts while Vite bundles ufc-parse.mjs.
import {
  UFC_ORIGIN,
  englishUrl,
  parseEventsListing,
  parseUfcEventPage,
} from "@/lib/ufc-parse";

// Live client-side loader for UFC — parsed straight from ufc.com, no API.
//
// ufc.com is server-rendered but sends no CORS headers, so (exactly like the
// RAF tab) pages are fetched through a public CORS proxy and parsed in the
// browser. The parser itself is shared with the build-time scraper
// (scripts/scrape-ufc.mjs), which bundles a snapshot at /ufc-events.json:
// it serves both as the offline fallback and as the deep results archive —
// the live scrape only walks the first listing page (all upcoming cards +
// the freshest results), older events come from the snapshot merge.

const LISTING_URL = `${UFC_ORIGIN}/events`;
const FALLBACK_URL = "/ufc-events.json";

const CACHE_KEY = "ufc-tracker:events:v6";
// Scraping ~16 pages through a free proxy is slow cold, so cache longer than
// the old ESPN feed's 10 minutes; results still refresh a few times per day.
const CACHE_TTL_MS = 30 * 60 * 1000;

async function fetchLive(): Promise<MmaEvent[]> {
  const listing = parseEventsListing(
    await fetchViaProxy(englishUrl(LISTING_URL))
  );
  if (listing.length === 0) throw new Error("UFC listing parsed empty");

  // Fetch every event page in parallel; a single failed page shouldn't sink
  // the whole load, so failures collapse to null and get filtered out.
  const pages = await Promise.all(
    listing.map(async (entry) => {
      try {
        return parseUfcEventPage(
          await fetchViaProxy(englishUrl(entry.url)),
          entry.url,
          entry
        );
      } catch {
        return null;
      }
    })
  );
  return pages.filter((e): e is MmaEvent => e !== null);
}

/** Live events win over snapshot ones; the snapshot extends the archive. */
async function mergeWithSnapshot(live: MmaEvent[]): Promise<MmaEvent[]> {
  const byId = new Map(live.map((e) => [e.id, e]));
  try {
    for (const ev of await fetchSnapshot(FALLBACK_URL)) {
      if (!byId.has(ev.id)) byId.set(ev.id, ev);
    }
  } catch {
    // Snapshot missing (e.g. dev server before first scrape) — live data only.
  }
  return [...byId.values()].sort((a, b) => +new Date(a.date) - +new Date(b.date));
}

/**
 * Load UFC events: fresh cache → live scrape via CORS proxy (merged with the
 * bundled archive) → stale cache → bundled snapshot alone. Same contract as
 * the RAF loader.
 */
export async function loadUfcEvents(): Promise<LoadResult> {
  const cached = readEventsCache(CACHE_KEY);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return { events: cached.events, stale: false };
  }

  try {
    const live = await fetchLive();
    if (live.length === 0) throw new Error("No UFC events parsed");
    const events = await mergeWithSnapshot(live);
    writeEventsCache(CACHE_KEY, events);
    return { events, stale: false };
  } catch {
    if (cached) return { events: cached.events, stale: true };
    const events = await fetchSnapshot(FALLBACK_URL);
    return { events, stale: true };
  }
}

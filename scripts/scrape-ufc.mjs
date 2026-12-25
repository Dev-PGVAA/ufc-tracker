// Build-time scraper for ufc.com.
//
// Walks the server-rendered events listing (upcoming + several pages of past
// results) and every event page, then emits a static `public/ufc-events.json`
// snapshot the UFC tab uses as an offline/archive fallback. The client-side
// live loader (src/lib/ufc.ts) shares the exact same parser, so the snapshot
// and the live scrape always agree on shape.

import { saveSnapshot } from "./save-snapshot.mjs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  UFC_ORIGIN,
  englishUrl,
  parseEventsListing,
  parseUfcEventPage,
} from "../src/lib/ufc-parse.mjs";

export const UFC_SNAPSHOT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/ufc-events.json"
);

// Listing pages to walk: page 0 holds all upcoming cards + the freshest past
// results; further pages extend the results archive.
const LISTING_PAGES = 3;
const CONCURRENCY = 6;

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

async function fetchText(url) {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

async function mapLimit(items, concurrency, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await fn(items[index], index);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

async function collectListing() {
  const pages = await mapLimit(
    Array.from({ length: LISTING_PAGES }, (_, page) => page),
    LISTING_PAGES,
    async (page) => {
      const url = englishUrl(
        page === 0 ? `${UFC_ORIGIN}/events` : `${UFC_ORIGIN}/events?page=${page}`
      );
      try {
        return parseEventsListing(await fetchText(url));
      } catch (err) {
        console.warn(`  ✗ listing page ${page}: ${err.message}`);
        return [];
      }
    }
  );
  const byUrl = new Map();
  for (const entries of pages) {
    for (const entry of entries) {
      if (!byUrl.has(entry.url)) byUrl.set(entry.url, entry);
    }
  }
  return [...byUrl.values()];
}

export async function scrapeUfc() {
  const listing = await collectListing();
  console.log(`[UFC] Found ${listing.length} events on the listing`);

  const parsed = await mapLimit(listing, CONCURRENCY, async (entry) => {
    try {
      const ev = parseUfcEventPage(
        await fetchText(englishUrl(entry.url)),
        entry.url,
        entry
      );
      if (!ev) throw new Error("No fight card parsed");
      console.log(
        `  ✓ ${ev.shortName.padEnd(18)} ${String(ev.fights.length).padStart(2)} bouts  ${ev.state}  ${ev.venue?.city ?? ""}`
      );
      return ev;
    } catch (err) {
      console.warn(`  ✗ ${entry.url}: ${err.message}`);
      return null;
    }
  });

  const events = parsed.filter(Boolean);
  const count = await saveSnapshot(UFC_SNAPSHOT_PATH, events);
  console.log(`[UFC] Wrote ${count} events (${events.length} refreshed) → ${UFC_SNAPSHOT_PATH}`);
  return { count, refreshed: events.length };
}

const isDirect =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirect) {
  scrapeUfc().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

// Build-time scraper for ufc.com.
//
// Walks the server-rendered events listing (upcoming + several pages of past
// results) and every event page, then emits a static `public/ufc-events.json`
// snapshot the UFC tab uses as an offline/archive fallback. The client-side
// live loader (src/lib/ufc.ts) shares the exact same parser, so the snapshot
// and the live scrape always agree on shape.
//
// Re-run on every build (or manually via `pnpm scrape:ufc`).

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  UFC_ORIGIN,
  englishUrl,
  parseEventsListing,
  parseUfcEventPage,
} from "../src/lib/ufc-parse.mjs";

const OUT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/ufc-events.json"
);

// Listing pages to walk: page 0 holds all upcoming cards + the freshest past
// results; further pages extend the results archive.
const LISTING_PAGES = 3;

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (ufc-scraper)" },
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

async function collectListing() {
  const byUrl = new Map();
  for (let page = 0; page < LISTING_PAGES; page++) {
    const url = englishUrl(
      page === 0 ? `${UFC_ORIGIN}/events` : `${UFC_ORIGIN}/events?page=${page}`
    );
    try {
      for (const entry of parseEventsListing(await fetchText(url))) {
        if (!byUrl.has(entry.url)) byUrl.set(entry.url, entry);
      }
    } catch (err) {
      console.warn(`  ✗ listing page ${page}: ${err.message}`);
    }
  }
  return [...byUrl.values()];
}

async function main() {
  const listing = await collectListing();
  console.log(`Found ${listing.length} events on the listing`);

  const events = [];
  for (const entry of listing) {
    try {
      const ev = parseUfcEventPage(
        await fetchText(englishUrl(entry.url)),
        entry.url,
        entry
      );
      if (ev) events.push(ev);
      console.log(
        `  ✓ ${(ev?.shortName ?? "?").padEnd(18)} ${String(ev?.fights.length ?? 0).padStart(2)} bouts  ${ev?.state ?? "-"}  ${ev?.venue?.city ?? ""}`
      );
    } catch (err) {
      console.warn(`  ✗ ${entry.url}: ${err.message}`);
    }
  }

  events.sort((a, b) => +new Date(a.date) - +new Date(b.date));
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(events, null, 2));
  console.log(`\nWrote ${events.length} events → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Build-time scraper for Bare Knuckle Fighting Championship (bkfc.com).
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BKFC_ORIGIN,
  extractBkfcStatsUrl,
  parseBkfcListing,
  parseBkfcEventPage,
} from "../src/lib/bkfc-parse.mjs";
import { saveSnapshot } from "./save-snapshot.mjs";

export const BKFC_SNAPSHOT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/bkfc-events.json"
);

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

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, {
      headers: { ...FETCH_HEADERS, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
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

export async function scrapeBkfc() {
  const [upHtml, pastHtml] = await Promise.all([
    fetchText(`${BKFC_ORIGIN}/events`),
    fetchText(`${BKFC_ORIGIN}/event-past/past`).catch(() => ""),
  ]);
  const urls = [...new Set([...parseBkfcListing(upHtml, 8), ...parseBkfcListing(pastHtml, 14)])];
  console.log(`[BKFC] Found ${urls.length} event pages`);

  const parsed = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      const html = await fetchText(url);
      const statsUrl = extractBkfcStatsUrl(html);
      const stats = statsUrl ? await fetchJsonSafe(statsUrl) : null;
      const ev = parseBkfcEventPage(html, url, stats);
      if (!ev) {
        console.log(`  - skipped ${url} (no fight card yet)`);
        return null;
      }
      console.log(`  ✓ ${ev.shortName.padEnd(24)} ${String(ev.fights.length).padStart(2)} bouts  ${ev.state}`);
      return ev;
    } catch (err) {
      console.warn(`  ✗ ${url}: ${err.message}`);
      return null;
    }
  });

  const events = parsed.filter(Boolean);
  const count = await saveSnapshot(BKFC_SNAPSHOT_PATH, events);
  console.log(`[BKFC] Wrote ${count} events (${events.length} refreshed) → ${BKFC_SNAPSHOT_PATH}`);
  return { count, refreshed: events.length };
}

const isDirect =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirect) {
  scrapeBkfc().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

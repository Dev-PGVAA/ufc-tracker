// Build-time scraper for ONE Championship (onefc.com).
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ONE_ORIGIN,
  parseOneListing,
  parseOneEventPage,
} from "../src/lib/one-parse.mjs";
import { saveSnapshot } from "./save-snapshot.mjs";

export const ONE_SNAPSHOT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/one-events.json"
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

export async function scrapeOne() {
  const urls = parseOneListing(await fetchText(`${ONE_ORIGIN}/events/`));
  console.log(`[ONE] Found ${urls.length} event pages`);

  const parsed = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      const ev = parseOneEventPage(await fetchText(url), url);
      if (!ev) {
        console.log(`  - skipped ${url} (no fight card yet)`);
        return null;
      }
      console.log(`  ✓ ${ev.shortName.padEnd(22)} ${String(ev.fights.length).padStart(2)} bouts  ${ev.state}`);
      return ev;
    } catch (err) {
      console.warn(`  ✗ ${url}: ${err.message}`);
      return null;
    }
  });

  const events = parsed.filter(Boolean);
  const count = await saveSnapshot(ONE_SNAPSHOT_PATH, events);
  console.log(`[ONE] Wrote ${count} events (${events.length} refreshed) → ${ONE_SNAPSHOT_PATH}`);
  return { count, refreshed: events.length };
}

const isDirect =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirect) {
  scrapeOne().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

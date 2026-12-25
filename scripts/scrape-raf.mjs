// Shared parser keeps bundled and browser data in sync across site redesigns.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RAF_ORIGIN, parseRafSitemap, parseRafEventPage } from "../src/lib/raf-parse.mjs";
import { saveSnapshot } from "./save-snapshot.mjs";

export const RAF_SNAPSHOT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/raf-events.json"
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

export async function scrapeRaf() {
  const urls = parseRafSitemap(await fetchText(`${RAF_ORIGIN}/sitemap.xml`));
  console.log(`[RAF] Found ${urls.length} event pages in sitemap`);

  const parsed = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      const ev = parseRafEventPage(await fetchText(url), url);
      if (!ev) {
        console.log(`  - skipped ${url} (no dated fight card yet)`);
        return null;
      }
      console.log(`  ✓ ${ev.shortName.padEnd(15)} ${ev.fights.length} bouts  ${ev.state}`);
      return ev;
    } catch (err) {
      console.warn(`  ✗ ${url}: ${err.message}`);
      return null;
    }
  });

  const events = parsed.filter(Boolean);
  const count = await saveSnapshot(RAF_SNAPSHOT_PATH, events);
  console.log(`[RAF] Wrote ${count} events (${events.length} refreshed) → ${RAF_SNAPSHOT_PATH}`);
  return { count, refreshed: events.length };
}

const isDirect =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirect) {
  scrapeRaf().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

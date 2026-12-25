// Build-time scraper for Professional Fighters League (pflmma.com).
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PFL_ORIGIN,
  parsePflListing,
  parsePflEventPage,
  enrichPflEvent,
} from "../src/lib/pfl-parse.mjs";
import { saveSnapshot } from "./save-snapshot.mjs";

export const PFL_SNAPSHOT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../public/pfl-events.json"
);

const CONCURRENCY = 5;
const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

function extractCookies(res) {
  const list =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);
  return list
    .map((c) => c.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function fetchEventPage(url) {
  const res = await fetch(url, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return { html: await res.text(), cookie: extractCookies(res) };
}

async function fetchPflEventWithEnrichment(url) {
  let page = await fetchEventPage(url);
  let base = parsePflEventPage(page.html, url);
  // Some cached PFL event pages omit the structured fight card.
  if (!base) {
    page = await fetchEventPage(`${url}?lang=en`);
    base = parsePflEventPage(page.html, url);
  }
  if (!base) return null;

  const csrf = page.html.match(/'X-CSRF-TOKEN':\s*'([^']+)'/)?.[1];
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop();
  const cookie = page.cookie;
  if (!csrf || !slug || !cookie) return base;

  const postHeaders = {
    ...FETCH_HEADERS,
    "X-CSRF-TOKEN": csrf,
    "X-Requested-With": "XMLHttpRequest",
    Cookie: cookie,
    Referer: url,
  };

  const [smtBouts, fcHtml] = await Promise.all([
    fetch(`${PFL_ORIGIN}/smt/v2/${slug}`, {
      method: "POST",
      headers: postHeaders,
      signal: AbortSignal.timeout(12_000),
    })
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []),
    fetch(`${PFL_ORIGIN}/ajax/get_fight_card_component`, {
      method: "POST",
      headers: {
        ...postHeaders,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: `event_tag=${encodeURIComponent(slug)}&is_mobile=0`,
      signal: AbortSignal.timeout(12_000),
    })
      .then((r) => (r.ok ? r.text() : ""))
      .catch(() => ""),
  ]);

  return enrichPflEvent(base, smtBouts, fcHtml);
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

export async function scrapePfl() {
  const res = await fetch(`${PFL_ORIGIN}/events`, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${PFL_ORIGIN}/events → ${res.status}`);
  const urls = parsePflListing(await res.text(), 16);
  console.log(`[PFL] Found ${urls.length} event pages`);

  const parsed = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      const ev = await fetchPflEventWithEnrichment(url);
      if (!ev) {
        console.log(`  - skipped ${url} (no fight card)`);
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
  const count = await saveSnapshot(PFL_SNAPSHOT_PATH, events);
  console.log(`[PFL] Wrote ${count} events (${events.length} refreshed) → ${PFL_SNAPSHOT_PATH}`);
  return { count, refreshed: events.length };
}

const isDirect =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirect) {
  scrapePfl().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

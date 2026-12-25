import type { LoadOptions, LoadResult, MmaEvent } from "@/types";
import { fetchViaProxy, loadScrapedEvents, mapLimit } from "@/lib/scrape";
import {
  BKFC_ORIGIN,
  extractBkfcStatsUrl,
  parseBkfcListing,
  parseBkfcEventPage,
} from "@/lib/bkfc-parse";

const CACHE_KEY = "ufc-tracker:bkfc:v1";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CONCURRENCY = 5;

async function fetchStatsJson(statsUrl: string): Promise<Record<string, unknown> | null> {
  try {
    // xapi.mmareg.com sends Access-Control-Allow-Origin: *, so fetch directly first.
    const res = await fetch(statsUrl, { signal: AbortSignal.timeout(10_000) });
    if (res.ok) return (await res.json()) as Record<string, unknown>;
  } catch {
    // Fallback to proxy if direct fetch is blocked.
  }
  try {
    return JSON.parse(await fetchViaProxy(statsUrl)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function fetchLive(options?: LoadOptions): Promise<LoadResult> {
  const fetchOpts = { force: options?.force };
  const [upHtml, pastHtml] = await Promise.all([
    fetchViaProxy(`${BKFC_ORIGIN}/events`, fetchOpts),
    fetchViaProxy(`${BKFC_ORIGIN}/event-past/past`, fetchOpts).catch(() => ""),
  ]);
  const urls = Array.from(
    new Set([...parseBkfcListing(upHtml, 8), ...parseBkfcListing(pastHtml, 14)])
  );
  if (!urls.length) throw new Error("BKFC listing parsed empty");

  let failed = false;
  const pages = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      const html = await fetchViaProxy(url, fetchOpts);
      const statsUrl = extractBkfcStatsUrl(html);
      const stats = statsUrl ? await fetchStatsJson(statsUrl) : null;
      return parseBkfcEventPage(html, url, stats);
    } catch {
      failed = true;
      return null;
    }
  });
  return {
    events: pages.filter((event): event is MmaEvent => event !== null),
    stale: failed,
  };
}

export function loadBkfcEvents(options?: LoadOptions): Promise<LoadResult> {
  return loadScrapedEvents(CACHE_KEY, "/bkfc-events.json", CACHE_TTL_MS, fetchLive, options);
}

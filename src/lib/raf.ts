import type { LoadOptions, LoadResult, MmaEvent } from "@/types";
import { fetchViaProxy, loadScrapedEvents, mapLimit } from "@/lib/scrape";
import { RAF_ORIGIN, parseRafSitemap, parseRafEventPage } from "@/lib/raf-parse";

const CACHE_KEY = "ufc-tracker:raf:v6";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CONCURRENCY = 5;

// Keep the existing export for callers while sharing parsing with the build.
export { parseRafEventPage as parseEventPage } from "@/lib/raf-parse";

async function fetchLive(options?: LoadOptions): Promise<LoadResult> {
  const fetchOpts = { force: options?.force };
  const urls = parseRafSitemap(
    await fetchViaProxy(`${RAF_ORIGIN}/sitemap.xml`, fetchOpts)
  );
  if (!urls.length) throw new Error("RAF sitemap parsed empty");
  let failed = false;
  const pages = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      return parseRafEventPage(await fetchViaProxy(url, fetchOpts), url);
    } catch {
      failed = true;
      return null;
    }
  });
  return {
    events: pages.filter((event): event is MmaEvent => event !== null),
    // Announced placeholder pages (e.g. "SUMMER 2027" with no bouts) return null
    // without failing; only real fetch errors should mark the result stale.
    stale: failed,
  };
}

export function loadRafEvents(options?: LoadOptions): Promise<LoadResult> {
  return loadScrapedEvents(CACHE_KEY, "/raf-events.json", CACHE_TTL_MS, fetchLive, options);
}

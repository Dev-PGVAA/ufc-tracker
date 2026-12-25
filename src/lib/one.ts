import type { LoadOptions, LoadResult, MmaEvent } from "@/types";
import { fetchViaProxy, loadScrapedEvents, mapLimit } from "@/lib/scrape";
import { ONE_ORIGIN, parseOneListing, parseOneEventPage } from "@/lib/one-parse";

const CACHE_KEY = "ufc-tracker:one:v1";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CONCURRENCY = 4;
const LIVE_PAST_LIMIT = 6;

async function fetchLive(options?: LoadOptions): Promise<LoadResult> {
  const fetchOpts = { force: options?.force };
  // The snapshot includes the longer archive. Refresh the schedule and recent results.
  const urls = parseOneListing(
    await fetchViaProxy(`${ONE_ORIGIN}/events/`, fetchOpts),
    { maxPast: LIVE_PAST_LIMIT }
  );
  if (!urls.length) throw new Error("ONE listing parsed empty");
  let failed = false;
  const pages = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      return parseOneEventPage(await fetchViaProxy(url, fetchOpts), url);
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

export function loadOneEvents(options?: LoadOptions): Promise<LoadResult> {
  return loadScrapedEvents(CACHE_KEY, "/one-events.json", CACHE_TTL_MS, fetchLive, options);
}

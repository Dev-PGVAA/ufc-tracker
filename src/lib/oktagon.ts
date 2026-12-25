import type { LoadOptions, LoadResult, MmaEvent } from "@/types";
import { fetchViaProxy, loadScrapedEvents, mapLimit } from "@/lib/scrape";
import {
  OKTAGON_ORIGIN,
  parseOktagonListing,
  parseOktagonEventPage,
} from "@/lib/oktagon-parse";

const CACHE_KEY = "ufc-tracker:oktagon:v1";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CONCURRENCY = 5;

async function fetchLive(options?: LoadOptions): Promise<LoadResult> {
  const fetchOpts = { force: options?.force };
  const urls = parseOktagonListing(
    await fetchViaProxy(`${OKTAGON_ORIGIN}/en/events/`, fetchOpts)
  );
  if (!urls.length) throw new Error("OKTAGON listing parsed empty");
  let failed = false;
  const pages = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      return parseOktagonEventPage(await fetchViaProxy(url, fetchOpts), url);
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

export function loadOktagonEvents(options?: LoadOptions): Promise<LoadResult> {
  return loadScrapedEvents(CACHE_KEY, "/oktagon-events.json", CACHE_TTL_MS, fetchLive, options);
}

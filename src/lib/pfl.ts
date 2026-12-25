import type { LoadOptions, LoadResult, MmaEvent } from "@/types";
import { fetchSnapshot, fetchViaProxy, loadScrapedEvents, mapLimit } from "@/lib/scrape";
import { PFL_ORIGIN, parsePflListing, parsePflEventPage } from "@/lib/pfl-parse";

const CACHE_KEY = "ufc-tracker:pfl:v1";
const CACHE_TTL_MS = 30 * 60 * 1000;
const CONCURRENCY = 5;

/** Preserve richer build-time media & weight classes when refreshing via plain GET. */
function carryMedia(fresh: MmaEvent, saved?: MmaEvent): MmaEvent {
  if (!saved) return fresh;
  const byPair = new Map(
    saved.fights.map((f) => [
      `${f.fighters[0].name.toLowerCase()}|${f.fighters[1].name.toLowerCase()}`,
      f,
    ])
  );
  for (const fight of fresh.fights) {
    const prev = byPair.get(
      `${fight.fighters[0].name.toLowerCase()}|${fight.fighters[1].name.toLowerCase()}`
    );
    if (!prev) continue;
    if (fight.weightClass === "MMA" && prev.weightClass !== "MMA") {
      fight.weightClass = prev.weightClass;
    }
    if (fight.state === "post" && prev.detail && prev.detail.length > fight.detail.length) {
      fight.detail = prev.detail;
    }
    for (let i = 0; i < 2; i++) {
      fight.fighters[i].photo ||= prev.fighters[i].photo;
      fight.fighters[i].flag ||= prev.fighters[i].flag;
      fight.fighters[i].country ||= prev.fighters[i].country;
    }
  }
  return fresh;
}

async function fetchLive(options?: LoadOptions): Promise<LoadResult> {
  const fetchOpts = { force: options?.force };
  const [listingHtml, snapshot] = await Promise.all([
    fetchViaProxy(`${PFL_ORIGIN}/events`, fetchOpts),
    fetchSnapshot("/pfl-events.json").catch(() => [] as MmaEvent[]),
  ]);
  const savedById = new Map(snapshot.map((e) => [e.id, e]));
  const urls = parsePflListing(listingHtml, 14);
  if (!urls.length) throw new Error("PFL listing parsed empty");

  let failed = false;
  const pages = await mapLimit(urls, CONCURRENCY, async (url) => {
    try {
      const ev = parsePflEventPage(await fetchViaProxy(url, fetchOpts), url)
        ?? parsePflEventPage(await fetchViaProxy(`${url}?lang=en`, fetchOpts), url);
      return ev ? carryMedia(ev, savedById.get(ev.id)) : null;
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

export function loadPflEvents(options?: LoadOptions): Promise<LoadResult> {
  return loadScrapedEvents(CACHE_KEY, "/pfl-events.json", CACHE_TTL_MS, fetchLive, options);
}

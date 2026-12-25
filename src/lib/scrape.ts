import type { LoadOptions, LoadResult, MmaEvent } from "@/types";

// Shared plumbing for the "no backend" scraping loaders (UFC + RAF): fetching
// cross-origin HTML through public CORS proxies and persisting normalized
// events in localStorage.

// Static deployments can try a public proxy; local development uses the
// same-origin endpoint so it does not depend on third-party proxy availability.
const PROXIES = [
  "https://api.allorigins.win/raw?url=",
];

const PROXY_TIMEOUT_MS = 12_000;

export interface FetchProxyOptions {
  force?: boolean;
}

/** Fetch a cross-origin page as text, falling through the proxy list. */
export async function fetchViaProxy(
  url: string,
  options?: FetchProxyOptions
): Promise<string> {
  let lastError: unknown;
  const devProxy = options?.force ? "/__scrape?refresh=1&url=" : "/__scrape?url=";
  const proxies = import.meta.env?.DEV ? [devProxy, ...PROXIES] : PROXIES;
  for (const proxy of proxies) {
    try {
      const res = await fetch(proxy + encodeURIComponent(url), {
        signal: AbortSignal.timeout(PROXY_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Proxy responded ${res.status} for ${url}`);
      return await res.text();
    } catch (err) {
      lastError = err; // try the next proxy
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`All proxies failed for ${url}`);
}

/** Run async work with bounded concurrency so we don't burst proxies or origins. */
export async function mapLimit<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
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

export interface CacheEntry {
  savedAt: number;
  events: MmaEvent[];
}

export function readEventsCache(key: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(key);
    const entry = raw ? JSON.parse(raw) : null;
    return entry && Number.isFinite(entry.savedAt) && isEvents(entry.events)
      ? entry as CacheEntry : null;
  } catch {
    return null;
  }
}

export function writeEventsCache(key: string, events: MmaEvent[]): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ savedAt: Date.now(), events } satisfies CacheEntry)
    );
  } catch {
    // Storage full or blocked — non-fatal, we just lose caching.
  }
}

/** Fetch a same-origin JSON snapshot bundled at build time. */
export async function fetchSnapshot(url: string): Promise<MmaEvent[]> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-cache" });
  if (!res.ok) throw new Error(`Snapshot ${url} responded ${res.status}`);
  const events = await res.json();
  if (!isEvents(events)) throw new Error(`Invalid event snapshot: ${url}`);
  return events;
}

/** Validate data before it can reach components that require a full fight card. */
export function isEvents(value: unknown): value is MmaEvent[] {
  return Array.isArray(value) && value.length > 0 && value.every((e) =>
    e && typeof e.id === "string" && e.id.length > 0 && typeof e.name === "string" &&
    typeof e.shortName === "string" && Number.isFinite(Date.parse(e.date)) &&
    ["pre", "in", "post"].includes(e.state) && Array.isArray(e.fights) &&
    e.fights.length > 0 && e.fights.every((f: MmaEvent["fights"][number]) =>
      f && Array.isArray(f.fighters) && f.fighters.length === 2 &&
      f.fighters.every((x) => x && typeof x.name === "string")
    )
  );
}

export function mergeEvents(primary: MmaEvent[], archive: MmaEvent[]): MmaEvent[] {
  const byId = new Map(archive.map((e) => [e.id, e]));
  for (const event of primary) byId.set(event.id, event);
  return [...byId.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

/** Show usable saved data immediately while the live request refreshes it. */
export async function loadScrapedEvents(
  key: string,
  snapshotUrl: string,
  ttl: number,
  live: (options: LoadOptions) => Promise<LoadResult>,
  options: LoadOptions = {},
): Promise<LoadResult> {
  const cached = readEventsCache(key);
  const fresh = cached && Date.now() - cached.savedAt < ttl;

  let saved = cached?.events ?? [];
  try {
    saved = mergeEvents(await fetchSnapshot(snapshotUrl), saved);
  } catch {
    // Keep the cache if the bundled file is unavailable or malformed.
  }
  if (fresh && !options.force) {
    return { events: mergeEvents(cached.events, saved), stale: false };
  }
  if (saved.length) options.onUpdate?.({ events: saved, stale: true });

  try {
    const result = await live(options);
    if (!isEvents(result.events)) throw new Error("No valid events from live source");
    const events = mergeEvents(result.events, saved);
    if (!result.stale) writeEventsCache(key, events);
    return { events, stale: result.stale };
  } catch (error) {
    if (saved.length) return { events: saved, stale: true };
    throw error;
  }
}

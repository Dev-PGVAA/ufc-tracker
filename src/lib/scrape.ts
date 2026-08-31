import type { MmaEvent } from "@/types";

// Shared plumbing for the "no backend" scraping loaders (UFC + RAF): fetching
// cross-origin HTML through public CORS proxies and persisting normalized
// events in localStorage.

// Public CORS proxies, tried in order. corsproxy.io only serves browser
// user-agents; allorigins is the reverse — together they cover both cases.
const PROXIES = [
  "https://corsproxy.io/?url=",
  "https://api.allorigins.win/raw?url=",
];

const PROXY_TIMEOUT_MS = 20_000;

/** Fetch a cross-origin page as text, falling through the proxy list. */
export async function fetchViaProxy(url: string): Promise<string> {
  let lastError: unknown;
  for (const proxy of PROXIES) {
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

export interface CacheEntry {
  savedAt: number;
  events: MmaEvent[];
}

export function readEventsCache(key: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as CacheEntry) : null;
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
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Snapshot ${url} responded ${res.status}`);
  return (await res.json()) as MmaEvent[];
}

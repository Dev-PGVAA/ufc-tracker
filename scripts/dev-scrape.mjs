// Local development can fetch the promotions directly without a public CORS proxy.
export function allowedSource(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    switch (url.hostname) {
      case "www.ufc.com":
        return /^\/events\/?$|^\/event\/[a-z0-9_-]+\/?$/i.test(url.pathname);
      case "pflmma.com":
        return /^\/events\/?$|^\/event\/[a-z0-9_-]+\/?$/i.test(url.pathname);
      case "www.onefc.com":
        return /^\/events\/?$|^\/events\/[a-z0-9_-]+\/?$/i.test(url.pathname);
      case "oktagonmma.com":
        return /^\/en\/events\/?$|^\/en\/events\/[a-z0-9_-]+\/?$/i.test(url.pathname);
      case "www.bkfc.com":
        return /^\/events\/?$|^\/event-past\/past\/?$|^\/events\/[a-z0-9_-]+\/?$/i.test(url.pathname);
      case "xapi.mmareg.com":
        return url.pathname === "/api/v2/bkfc/" &&
          url.searchParams.get("modifier") === "event-stats" &&
          /^\d+$/.test(url.searchParams.get("id") ?? "");
      case "www.realamericanfreestyle.com":
        return /^\/sitemap\.xml$|^\/events\/[a-z0-9_-]+\/?$/i.test(url.pathname);
      default:
        return false;
    }
  } catch {
    return false;
  }
}

const MAX_REDIRECTS = 3;
const CACHE_TTL_MS = 30 * 60 * 1000;

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

async function fetchAllowed(initialUrl) {
  let current = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(current, {
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(12_000),
      redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`Redirect missing location (${response.status})`);
      const next = new URL(location, current).href;
      if (!allowedSource(next)) throw new Error("Disallowed redirect target");
      current = next;
      continue;
    }
    if (!response.ok) throw new Error(`Source responded ${response.status}`);
    return await response.text();
  }
  throw new Error("Too many redirects");
}

export default function devScrape() {
  const cache = new Map();
  const pending = new Map();
  async function fetchPage(url, bypassCache = false) {
    if (!bypassCache) {
      const saved = cache.get(url);
      if (saved && Date.now() - saved.time < CACHE_TTL_MS) return saved.text;
      if (pending.has(url)) return pending.get(url);
    }
    const request = (async () => {
      const text = await fetchAllowed(url);
      if (cache.size >= 128) cache.delete(cache.keys().next().value);
      cache.set(url, { text, time: Date.now() });
      return text;
    })();
    if (!bypassCache) pending.set(url, request);
    try { return await request; } finally {
      if (pending.get(url) === request) pending.delete(url);
    }
  }
  return {
    name: "promotion-scrape",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const request = new URL(req.url ?? "/", "http://localhost");
        if (request.pathname !== "/__scrape") return next();
        const source = request.searchParams.get("url");
        if (req.method !== "GET" || !allowedSource(source)) {
          res.writeHead(400, { "Content-Type": "text/plain" });
          return res.end("Unsupported promotion URL");
        }
        const bypassCache = request.searchParams.get("refresh") === "1";
        try {
          const text = await fetchPage(source, bypassCache);
          res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
          res.end(text);
        } catch (error) {
          res.writeHead(502, { "Content-Type": "text/plain" });
          res.end(error instanceof Error ? error.message : String(error));
        }
      });
    },
  };
}

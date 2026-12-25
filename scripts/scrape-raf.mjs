// Shared parser keeps bundled and browser data in sync across site redesigns.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RAF_ORIGIN, parseRafSitemap, parseRafEventPage } from "../src/lib/raf-parse.mjs";
import { saveSnapshot } from "./save-snapshot.mjs";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/raf-events.json");

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (raf-scraper)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

async function main() {
  const urls = parseRafSitemap(await fetchText(`${RAF_ORIGIN}/sitemap.xml`));
  const events = [];
  for (const url of urls) {
    try {
      const ev = parseRafEventPage(await fetchText(url), url);
      if (!ev) throw new Error("No dated fight card parsed");
      events.push(ev);
      console.log(`  ✓ ${ev.shortName.padEnd(15)} ${ev.fights.length} bouts  ${ev.state}`);
    } catch (err) {
      console.warn(`  ✗ ${url}: ${err.message}`);
    }
  }
  const count = await saveSnapshot(OUT, events);
  console.log(`\nWrote ${count} events (${events.length} refreshed) → ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

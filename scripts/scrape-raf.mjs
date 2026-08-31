// Build-time scraper for Real American Freestyle (RAF).
//
// The RAF site (realamericanfreestyle.com) is a server-rendered Webflow site
// with no public JSON API and no permissive CORS headers, so the browser can't
// read it directly the way it reads ESPN. Instead we parse it here at build
// time and emit a static `public/raf-events.json` that the RAF tab loads
// same-origin. Re-run on every build (or manually via `pnpm scrape:raf`) to
// refresh the data.
//
// Output shape matches the `MmaEvent` type in src/types.ts so the RAF tab can
// reuse every UFC component unchanged.

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ORIGIN = "https://www.realamericanfreestyle.com";
const SITEMAP = `${ORIGIN}/sitemap.xml`;
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../public/raf-events.json");

// Weight-class labels used on the site (lowercased for matching). Kept as a set
// so a mis-detected bout boundary can't silently swallow a real weight class.
const WEIGHT_CLASSES = new Set(
  [
    "Catchweight",
    "Cactchweight", // sic — the site has this typo on some cards
    "Bantamweight",
    "Featherweight",
    "Lightweight",
    "Welterweight",
    "Middleweight",
    "Light heavyweight",
    "Cruiserweight",
    "Heavyweight",
  ].map((w) => w.toLowerCase())
);

async function fetchText(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (raf-scraper)" } });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.text();
}

/** Pull event slugs from the sitemap in their listed order. */
async function eventUrls() {
  const xml = await fetchText(SITEMAP);
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter((u) => u.includes("/events/"));
}

/**
 * Reduce a page to its visible, meaningful text lines. Webflow inlines a large
 * amount of CSS in <style> blocks and helper text; stripping those leaves the
 * regular content sequence the parser walks.
 */
function contentLines(html) {
  const stripped = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/g, "");
  const text = stripped.replace(/<[^>]+>/g, "\n");
  const lines = text
    .split("\n")
    .map((l) => decode(l.trim()))
    .filter((l) => l && !/^[-@.:)}{]|^\/\*/.test(l));
  // Collapse consecutive duplicates (Webflow renders many repeated labels).
  const out = [];
  for (const l of lines) if (out[out.length - 1] !== l) out.push(l);
  return out;
}

function decode(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ");
}

// The real event header carries a *timed* datetime ("August 29, 2025 8:00 PM").
// The date-only lines above it belong to the neighbour-events nav strip, so we
// anchor on the timed line to avoid picking a sibling event's date/city.
const TIMED_RE = /^([A-Z][a-z]+ \d{1,2}, \d{4}) (\d{1,2}:\d{2} (?:AM|PM))$/;
const CITY_RE = /^[A-Za-z .'\-]+, [A-Za-z][A-Za-z ]+$/;

/** Locate headline date + city from the event header block. */
function parseHeader(lines) {
  const anchor = lines.findIndex((l) => TIMED_RE.test(l));
  if (anchor < 0) return {};
  const [, date, time] = lines[anchor].match(TIMED_RE);
  // City is the first comma-shaped line after the header datetime.
  let city;
  for (let i = anchor + 1; i < Math.min(anchor + 6, lines.length); i++) {
    if (CITY_RE.test(lines[i]) && !WEIGHT_CLASSES.has(lines[i].toLowerCase())) {
      city = lines[i];
      break;
    }
  }
  return { date, time, city };
}

/**
 * Pull one bout per `.event-card_card` block in the raw HTML. Each block holds
 * the eyebrow row (weight class + "main event"), two athlete name wrappers with
 * win/loss visibility tags, desktop + mobile headshots, and two flag icons.
 * Mirrors the selectors used by the client-side parser in src/lib/raf.ts.
 */
function parseBouts(html) {
  const blocks = html.split(/<div class="event-card_card">/).slice(1);
  return blocks.map((block) => {
    const eyebrows = [...block.matchAll(/event-card_card-eyebrow[^"]*">([^<]*)</g)].map(
      (m) => decode(m[1]).trim()
    );
    let wc = eyebrows.find((t) => WEIGHT_CLASSES.has(t.toLowerCase())) ?? "Catchweight";
    if (wc.toLowerCase() === "cactchweight") wc = "Catchweight";

    // Name + winner flag: the win-tag inside the wrapper is visible (no
    // w-condition-invisible class) only for the bout winner.
    const athletes = [
      ...block.matchAll(
        /event-card_athlete-name-wrapper[^>]*>\s*<div class="event-card_card-heading-text">([^<]+)<\/div><div class="(win-tag[^"]*)"/g
      ),
    ].map((m) => ({
      name: decode(m[1]).trim(),
      winner: !m[2].includes("w-condition-invisible"),
    }));

    // Desktop headshots only — the mobile duplicates carry a "mobile" class.
    const photos = [
      ...block.matchAll(/<img src="([^"]+)"[^>]*class="event-card_fighter-image"/g),
    ].map((m) => m[1]);
    const flags = [
      ...block.matchAll(/<img src="([^"]+)"[^>]*class="flag-icon"/g),
    ].map((m) => m[1]);

    return {
      weightClass: wc,
      isMain: eyebrows.some((t) => t.toLowerCase() === "main event"),
      a: { ...athletes[0], photo: photos[0], flag: flags[0] },
      b: { ...athletes[1], photo: photos[1], flag: flags[1] },
    };
  }).filter((bt) => bt.a?.name && bt.b?.name);
}

function fighter({ name, winner = false, photo, flag }) {
  return {
    id: undefined,
    name,
    shortName: name.split(" ").slice(-1)[0] || name,
    flag,
    country: undefined,
    photo,
    record: undefined,
    winner,
  };
}

function parseEvent(url, html) {
  const lines = contentLines(html);
  const name = (lines[0] || "RAF").trim();
  const slug = url.split("/").pop();
  const { date, time, city } = parseHeader(lines);

  const iso = toIso(date, time);
  const state = iso ? (new Date(iso) < new Date() ? "post" : "pre") : "pre";
  const bouts = parseBouts(html);

  const fights = bouts.map((bt, idx) => {
    // A bout is decided when either athlete carries a visible win tag.
    const decided = bt.a.winner || bt.b.winner;
    const fightState = decided ? "post" : state;
    return {
      id: `${slug}-${idx}`,
      weightClass: bt.weightClass,
      state: fightState,
      date: iso || new Date().toISOString(),
      detail: fightState === "post" ? "Final" : time ? `${date} · ${time}` : date || "",
      fighters: [fighter(bt.a), fighter(bt.b)],
      isMain: bt.isMain || idx === 0,
      rounds: 3,
    };
  });

  return {
    id: slug,
    name,
    shortName: (slug || "RAF").toUpperCase(),
    date: iso || new Date().toISOString(),
    state,
    url,
    venue: city ? { name: undefined, city, country: undefined } : undefined,
    broadcast: "Fox Nation",
    fights,
  };
}

function toIso(date, time) {
  if (!date) return undefined;
  const d = new Date(`${date}${time ? " " + time : " 12:00 PM"} UTC`);
  return Number.isNaN(+d) ? undefined : d.toISOString();
}

async function main() {
  const urls = await eventUrls();
  const events = [];
  for (const url of urls) {
    try {
      const html = await fetchText(url);
      const ev = parseEvent(url, html);
      if (ev.fights.length > 0) events.push(ev);
      console.log(`  ✓ ${ev.shortName.padEnd(12)} ${ev.fights.length} bouts  ${ev.state}  ${ev.venue?.city ?? ""}`);
    } catch (err) {
      console.warn(`  ✗ ${url}: ${err.message}`);
    }
  }
  events.sort((a, b) => +new Date(a.date) - +new Date(b.date));
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(events, null, 2));
  console.log(`\nWrote ${events.length} events → ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Parser for ufc.com pages, shared verbatim between the build-time scraper
// (scripts/scrape-ufc.mjs, Node) and the client-side live loader
// (src/lib/ufc.ts, browser). Regex-based instead of DOMParser so the exact
// same code runs in both runtimes — one source of truth for the selectors.
//
// ufc.com is a server-rendered Drupal site: the events listing
// (https://www.ufc.com/events) carries every card's URL, headline and unix
// timestamps, and each event page carries the full fight card — names, ranks,
// weight classes, photos, countries, odds and (once finished) per-corner
// win/loss outcomes with method/round/time.

export const UFC_ORIGIN = "https://www.ufc.com";

/**
 * ufc.com localizes by visitor geo (relevant when fetching through a CORS
 * proxy hosted abroad) — this Drupal param pins the content to English so the
 * parser's label matching stays reliable.
 */
export function englishUrl(url) {
  return url + (url.includes("?") ? "&" : "?") + "language_content_entity=en";
}

const NUMBERED_EVENT_RE = /^UFC \d+$/;
const SUFFIX_RE = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i;

function decode(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&apos;|&#(?:x27|0?39);/gi, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

const clean = (s) => decode(s ?? "").replace(/\s+/g, " ").trim();

function shortName(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && SUFFIX_RE.test(parts[parts.length - 1])) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] || name;
}

/** Strip tags and collapse whitespace-separated text lines. */
function textLines(html) {
  return html
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .map((l) => clean(l))
    .filter(Boolean);
}

// --- events listing ------------------------------------------------------------

/**
 * Pull one entry per result card on /events (both the upcoming and the past
 * sections): event URL, headline ("Chimaev vs Strickland") and the main-card
 * unix timestamp as a fallback for pages whose hero lacks one.
 */
export function parseEventsListing(html) {
  const cards = html.split(/class="c-card-event--result"/).slice(1);
  const seen = new Set();
  const out = [];
  for (const card of cards) {
    const head = card.match(
      /c-card-event--result__headline">\s*<a href="([^"]+)">([^<]+)<\/a>/
    );
    if (!head) continue;
    let url;
    try {
      const parsed = new URL(decode(head[1]).split("#")[0], UFC_ORIGIN);
      url = `${parsed.origin}${parsed.pathname}`;
    } catch {
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    const ts = card.match(/data-main-card-timestamp="(\d+)"/);
    out.push({
      url,
      headline: clean(head[2]),
      timestamp: ts ? Number(ts[1]) : undefined,
    });
  }
  return out;
}

// --- event page ----------------------------------------------------------------

function parseCornerName(block, corner) {
  const m = block.match(
    new RegExp(
      `c-listing-fight__corner-name--${corner}\\b[^>]*>([\\s\\S]*?)<\\/div>`
    )
  );
  if (!m) return "TBA";
  const given = m[1].match(/corner-given-name">([^<]*)</);
  const family = m[1].match(/corner-family-name">([^<]*)</);
  const name = [given?.[1], family?.[1]].map(clean).filter(Boolean).join(" ");
  // Some fighters (and "TBD" slots) render as bare link text without the
  // given/family spans — take the first line that looks like a name.
  return name || textLines(m[1]).find((l) => /\p{L}/u.test(l)) || "TBA";
}

/** Outcome ("win"/"loss"/"draw"/"nc") lives inside the per-corner body block. */
function parseCornerOutcome(block, corner) {
  const start = block.indexOf(`c-listing-fight__corner-body--${corner}`);
  if (start < 0) return undefined;
  // Scope to this corner: stop at the next corner body (red → blue), or take
  // the rest of the block (blue is the last corner in the markup).
  const rest = block.slice(start + 1);
  const next = rest.search(/c-listing-fight__corner-body--/);
  const section = next >= 0 ? rest.slice(0, next) : rest;
  const m = section.match(/c-listing-fight__outcome--(win|loss|draw|nc)\b/i);
  return m?.[1]?.toLowerCase();
}

function parseFightBlock(block, slug, index, eventIso, eventState) {
  const wcRaw = block.match(/c-listing-fight__class-text">([^<]*)</);
  const weightClass =
    clean(wcRaw?.[1])
      .replace(/ Bout$/i, "")
      .replace(/[-–\s]+$/, "") || "Catchweight";
  const isTitle = /title/i.test(weightClass);

  // Desktop headshots + ranks + countries + odds repeat in mobile markup —
  // the first red/blue pair is always the desktop one. Preserve empty rank
  // containers so a single ranked fighter's mobile duplicate can't spill into
  // the unranked opponent's slot.
  const photos = [
    ...block.matchAll(
      /<img[^>]*src="([^"]+)"[^>]*image-style-event-fight-card-upper-body-of-standing-athlete/g
    ),
  ].map((m) => m[1]);
  const ranks = [
    ...block.matchAll(
      /<([a-z][\w-]*)\b[^>]*c-listing-fight__corner-rank[^>]*>([\s\S]*?)<\/\1>/gi
    ),
  ].map((m) => textLines(m[2])[0] ?? "");
  const countries = [
    ...block.matchAll(/c-listing-fight__country-text">([^<]*)</g),
  ].map((m) => clean(m[1]));
  const odds = [
    ...block.matchAll(/c-listing-fight__odds-amount">([^<]*)</g),
  ].map((m) => clean(m[1]));

  const outcomeA = parseCornerOutcome(block, "red");
  const outcomeB = parseCornerOutcome(block, "blue");

  // "Decision - Split · R5 5:00" — built from the result strip.
  const method = block.match(/c-listing-fight__result-text method">([^<]*)</);
  const round = block.match(/c-listing-fight__result-text round">([^<]*)</);
  const time = block.match(/c-listing-fight__result-text time">([^<]*)</);
  const methodText = clean(method?.[1]);
  const decided = Boolean(outcomeA || outcomeB || methodText);

  const live =
    /c-listing-fight__banner--live(?!\s+hidden)(?![^"]*hidden)/.test(block);
  const state = decided ? "post" : live ? "in" : eventState;

  const isDraw = outcomeA === "draw" || outcomeB === "draw";
  const isNc = outcomeA === "nc" || outcomeB === "nc";
  const outcomePrefix = isDraw && !/\bdraw\b/i.test(methodText)
    ? "Draw"
    : isNc && !/\bno contest\b/i.test(methodText)
      ? "No Contest"
      : "";
  const finish = [
    outcomePrefix,
    methodText,
    [round?.[1] && `R${clean(round[1])}`, clean(time?.[1])]
      .filter(Boolean)
      .join(" "),
  ]
    .filter(Boolean)
    .join(" · ");

  const fighter = (corner, i) => {
    const name = parseCornerName(block, corner);
    return {
      id: undefined,
      name,
      shortName: shortName(name),
      flag: undefined,
      country: countries[i] || undefined,
      photo: photos[i] || undefined,
      record: undefined,
      rank: ranks[i] || undefined,
      odds: /^[+-]\d+$/.test(odds[i] ?? "") ? odds[i] : undefined,
      winner: (i === 0 ? outcomeA : outcomeB) === "win",
    };
  };
  const a = fighter("red", 0);
  const b = fighter("blue", 1);

  const fmid = block.match(/data-fmid="(\d+)"/);
  return {
    id: `${slug}-${fmid?.[1] ?? index}`,
    weightClass,
    state,
    date: eventIso,
    detail: state === "post" ? finish || "Final" : "",
    fighters: [a, b],
    // ufc.com lists the card top-down, main event first.
    isMain: index === 0,
    rounds: isTitle || index === 0 ? 5 : 3,
  };
}

function parseVenue(html) {
  const m = html.match(/field--name-venue[^>]*field__item">([\s\S]*?)<\/div>/);
  if (!m) return undefined;
  const lines = textLines(m[1]);
  if (lines.length === 0) return undefined;
  return {
    name: lines[0]?.replace(/,$/, "") || undefined,
    city: lines[1] || undefined,
    country: lines[2] || undefined,
  };
}

/**
 * Parse a ufc.com event page into the normalized MmaEvent shape.
 * `listing` (headline + timestamp from /events) enriches the bare page data.
 */
export function parseUfcEventPage(html, url, listing = {}) {
  const slug = url.split("/").filter(Boolean).pop() ?? "ufc";

  const h1 = textLines(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").join(" ");
  const shortTitle = h1 || slug.toUpperCase().replace(/-/g, " ");
  const headline = listing.headline;
  const sameOrPrefixed =
    headline &&
    (headline.toLowerCase() === shortTitle.toLowerCase() ||
      headline.toLowerCase().startsWith(`${shortTitle.toLowerCase()}:`) ||
      NUMBERED_EVENT_RE.test(headline));
  const name =
    headline && !sameOrPrefixed
      ? `${shortTitle}: ${headline}`
      : headline || shortTitle;

  const ts =
    html.match(/c-hero__headline-suffix[^>]*data-timestamp="(\d+)"/)?.[1] ??
    listing.timestamp;
  if (!ts || !Number.isFinite(Number(ts)) || Number(ts) <= 0) return null;
  const timestamp = new Date(Number(ts) * 1000);
  if (!Number.isFinite(+timestamp)) return null;
  const eventIso = timestamp.toISOString();

  const blocks = html.split(/<div class="c-listing-fight"/).slice(1);
  const started = +timestamp <= Date.now();
  const allDecided = blocks.length > 0 && blocks.every((b) =>
    /c-listing-fight__outcome--(win|loss|draw|nc)\b/i.test(b) ||
    /c-listing-fight__result-text method">\s*[^<\s]/.test(b)
  );
  // Results from prelims do not make an ongoing main card a completed event.
  const expired = Date.now() - +timestamp > 12 * 60 * 60 * 1000;
  const eventState = allDecided || (started && expired) ? "post" : started ? "in" : "pre";

  const fights = blocks.map((b, i) =>
    parseFightBlock(b, slug, i, eventIso, eventState)
  );
  if (fights.length === 0) return null;

  const state = fights.some((f) => f.state === "in") ? "in" : eventState;

  return {
    id: slug,
    name,
    shortName: shortTitle,
    date: eventIso,
    state,
    url,
    venue: parseVenue(html),
    broadcast: undefined,
    fights,
  };
}

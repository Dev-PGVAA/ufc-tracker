// Parser for ONE Championship (onefc.com), shared between the Node build
// scraper and browser live loader. Reads JSON-LD Event metadata + server-rendered
// `.event-matchup` cards without requiring browser DOM APIs.

export const ONE_ORIGIN = "https://www.onefc.com";

const SUFFIX_RE = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i;

let regionFormatter;
try {
  regionFormatter = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  regionFormatter = null;
}

function decode(value = "") {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#(?:x27|0?39);/gi, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

const text = (html = "") =>
  decode(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function shortName(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && SUFFIX_RE.test(parts[parts.length - 1])) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] || name;
}

function countryName(code) {
  if (!code || typeof code !== "string") return undefined;
  const trimmed = code.trim();
  if (trimmed.length === 2 && regionFormatter) {
    try {
      return regionFormatter.of(trimmed.toUpperCase()) || trimmed;
    } catch {
      return trimmed;
    }
  }
  return trimmed || undefined;
}

/**
 * Extract upcoming + recent past event URLs from https://www.onefc.com/events/.
 */
export function parseOneListing(html, { maxUpcoming = 10, maxPast = 12 } = {}) {
  const upIdx = html.indexOf('id="upcoming"');
  const pastIdx = html.indexOf('id="past"');
  const extractUrls = (chunk) => {
    const out = [];
    const seen = new Set();
    for (const m of chunk.matchAll(/https:\/\/www\.onefc\.com\/events\/([a-z0-9-]+)\//gi)) {
      if (m[1].toLowerCase() === "page") continue;
      const url = `https://www.onefc.com/events/${m[1]}/`;
      if (seen.has(url)) continue;
      seen.add(url);
      out.push(url);
    }
    return out;
  };

  let upcoming = [];
  let past = [];
  if (upIdx >= 0 && pastIdx > upIdx) {
    upcoming = extractUrls(html.slice(upIdx, pastIdx)).slice(0, maxUpcoming);
    past = extractUrls(html.slice(pastIdx)).slice(0, maxPast);
  } else {
    upcoming = extractUrls(html).slice(0, maxUpcoming + maxPast);
  }

  const seen = new Set();
  const out = [];
  for (const u of [...upcoming, ...past]) {
    if (seen.has(u)) continue;
    seen.add(u);
    out.push(u);
  }
  return out;
}

function extractEventJsonLd(html) {
  for (const m of html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1]);
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
          ? parsed["@graph"]
          : [parsed];
      const ev = items.find((x) => x && x["@type"] === "Event");
      if (ev) return ev;
    } catch {
      // Ignore invalid JSON-LD blocks.
    }
  }
  return null;
}

function extractDivsByClass(html, className) {
  const out = [];
  const opening = /<div\b[^>]*>/gi;
  for (const m of html.matchAll(opening)) {
    const cls = m[0].match(/\bclass=["']([^"']*)["']/i)?.[1] ?? "";
    if (!cls.split(/\s+/).includes(className)) continue;
    const start = m.index + m[0].length;
    const nested = /<\/?div\b[^>]*>/gi;
    nested.lastIndex = start;
    let depth = 1;
    let tok;
    while ((tok = nested.exec(html))) {
      depth += tok[0].startsWith("</") ? -1 : 1;
      if (depth === 0) {
        out.push(html.slice(start, tok.index));
        break;
      }
    }
  }
  return out;
}

function parseFace(block, side) {
  const m = block.match(
    new RegExp(`<(?:a|div)\\b[^>]*class="[^"]*\\bface${side}\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/(?:a|div)>\\s*(?=<(?:a|div)\\b[^>]*class="[^"]*\\bface|<div\\s+class="stats"|$)`, "i")
  );
  if (!m) return { photo: undefined, win: false, draw: false, nc: false, detail: "" };
  const body = m[1];
  const imgSrc = body.match(/<img[^>]*\bsrc="([^"]+)"/i)?.[1];
  const photo =
    imgSrc && !/generic_(?:male|female)-avatar/i.test(imgSrc) ? imgSrc : undefined;
  const stickerTag = body.match(/<div\s+class="([^"]*sticker[^"]*)"[^>]*>([\s\S]*?)<\/div>/i);
  const stickerCls = stickerTag?.[1] ?? "";
  const stickerBody = stickerTag?.[2] ?? "";
  const win = /\bis-win\b/i.test(stickerCls);
  const draw = /\bis-draw\b/i.test(stickerCls) || /\bdraw\b/i.test(text(stickerBody));
  const nc = /\bis-nc\b/i.test(stickerCls) || /\bno contest\b/i.test(text(stickerBody));
  const longDetail = stickerBody.match(/d-xxl-inline-block[^>]*>([\s\S]*?)<\/span>/i)?.[1];
  const shortDetail = stickerBody.match(/d-xxl-none[^>]*>([\s\S]*?)<\/span>/i)?.[1];
  const detail = text(longDetail || shortDetail || "");
  return { photo, win, draw, nc, detail };
}

function parseTableRow(statsHtml, headerName) {
  const m = statsHtml.match(
    new RegExp(`<tr[^>]*>\\s*<td[^>]*>([\\s\\S]*?)<\\/td>\\s*<th[^>]*>\\s*${headerName}\\s*<\\/th>\\s*<td[^>]*>([\\s\\S]*?)<\\/td>\\s*<\\/tr>`, "i")
  );
  if (!m) return [undefined, undefined];
  return [text(m[1]) || undefined, text(m[2]) || undefined];
}

function parseMatchup(block, slug, index, eventIso, eventState) {
  const titleRaw = block.match(/<div\s+class="title"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "";
  const weightClass = text(titleRaw) || "Catchweight";

  const statsHtml = block.match(/<div\s+class="stats"[^>]*>([\s\S]*?)<\/table>/i)?.[1] ?? "";
  let [nameA, nameB] = parseTableRow(statsHtml, "VS");
  if (!nameA || !nameB) {
    const vs = text(block.match(/<div\s+class="versus"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "");
    const parts = vs.split(/\s+vs\.?\s+/i);
    nameA = nameA || parts[0]?.trim();
    nameB = nameB || parts[1]?.trim();
  }
  if (!nameA || !nameB) return null;

  const [countryA, countryB] = parseTableRow(statsHtml, "Country");
  const [recordA, recordB] = parseTableRow(statsHtml, "Record");
  const face1 = parseFace(block, 1);
  const face2 = parseFace(block, 2);

  const decided = face1.win || face2.win || face1.draw || face2.draw || face1.nc || face2.nc;
  const state = decided ? "post" : eventState;
  const finish =
    face1.detail ||
    face2.detail ||
    (face1.draw || face2.draw
      ? "Draw"
      : face1.nc || face2.nc
        ? "No Contest"
        : "");

  const isTitle = /title|championship/i.test(weightClass);
  return {
    id: `${slug}-${index}`,
    weightClass,
    state,
    date: eventIso,
    detail: state === "post" ? finish || "Final" : "",
    fighters: [
      {
        id: undefined,
        name: nameA,
        shortName: shortName(nameA),
        flag: undefined,
        country: countryA,
        photo: face1.photo,
        record: recordA,
        rank: undefined,
        odds: undefined,
        winner: face1.win,
      },
      {
        id: undefined,
        name: nameB,
        shortName: shortName(nameB),
        flag: undefined,
        country: countryB,
        photo: face2.photo,
        record: recordB,
        rank: undefined,
        odds: undefined,
        winner: face2.win,
      },
    ],
    isMain: index === 0,
    rounds: isTitle ? 5 : 3,
  };
}

/**
 * Parse a ONE Championship event page into the normalized MmaEvent shape.
 */
export function parseOneEventPage(html, url, now = Date.now()) {
  const ld = extractEventJsonLd(html);
  if (!ld?.startDate) return null;
  const startMs = Date.parse(ld.startDate);
  if (!Number.isFinite(startMs)) return null;
  const eventIso = new Date(startMs).toISOString();

  const slug = new URL(url).pathname.split("/").filter(Boolean).pop() || "one";
  const body = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");

  // Extract matchup blocks; skip live-status preview duplicates by deduping on pair.
  const rawBlocks = extractDivsByClass(body, "event-matchup");
  if (!rawBlocks.length) return null;

  const started = startMs <= now;
  const expired = now - startMs >= 12 * 60 * 60 * 1000;
  const preliminaryState = started && expired ? "post" : started ? "in" : "pre";

  const fights = [];
  const seenPairs = new Set();
  for (const block of rawBlocks) {
    const bout = parseMatchup(block, slug, fights.length, eventIso, preliminaryState);
    if (!bout) continue;
    const key = `${bout.fighters[0].name.toLowerCase()}|${bout.fighters[1].name.toLowerCase()}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    bout.isMain = fights.length === 0;
    fights.push(bout);
  }
  if (!fights.length) return null;

  const allDecided = fights.every((f) => f.state === "post");
  const state =
    allDecided || (started && expired)
      ? "post"
      : started || fights.some((f) => f.state === "post")
        ? "in"
        : "pre";
  if (state === "post") {
    for (const f of fights) {
      f.state = "post";
      f.detail ||= "Final";
    }
  }

  const name = decode(ld.name || slug.toUpperCase().replace(/-/g, " ")).trim();
  const shortTitle = name.split(/\s*[:&]\s*/)[0].trim() || name;
  const loc = ld.location;
  const addr = loc?.address;
  const venue = loc
    ? {
        name: decode(loc.name || "").trim() || undefined,
        city: decode(addr?.addressLocality || addr?.addressRegion || "").trim() || undefined,
        country: countryName(addr?.addressCountry),
      }
    : undefined;

  return {
    id: slug,
    name,
    shortName: shortTitle,
    date: eventIso,
    state,
    url,
    venue: venue && (venue.name || venue.city || venue.country) ? venue : undefined,
    broadcast: "Watch.ONEFC.com",
    fights,
  };
}

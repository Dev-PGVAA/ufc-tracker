// Parser for Bare Knuckle Fighting Championship (bkfc.com + official xapi stats),
// shared between the Node build scraper and browser live loader.

import { parseRafDate } from "./raf-parse.mjs";

export const BKFC_ORIGIN = "https://www.bkfc.com";
export const BKFC_STATS_ORIGIN = "https://xapi.mmareg.com";

const SUFFIX_RE = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i;
const KEEP_UPPER = new Set(["BKFC", "UK", "USA", "US", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "MMA", "FN"]);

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

function titleCase(str) {
  if (!str) return "";
  return str
    .trim()
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (upper === "VS" || upper === "VS.") return "vs";
      if (KEEP_UPPER.has(upper)) return upper;
      if (/^[A-Z0-9'-]+$/.test(word) && word.length > 1) {
        return word
          .toLowerCase()
          .replace(/(^|[-'])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
      }
      return word;
    })
    .join(" ");
}

/** Extract unique /events/<slug> URLs from BKFC upcoming or past listing HTML. */
export function parseBkfcListing(html, limit = 14) {
  const seen = new Set();
  const out = [];
  for (const m of html.matchAll(/href="(\/events\/[a-z0-9-]+)"/gi)) {
    const url = `${BKFC_ORIGIN}${m[1]}`;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= limit) break;
  }
  return out;
}

/** Extract the official xapi.mmareg.com event stats URL embedded in a BKFC page. */
export function extractBkfcStatsUrl(html) {
  const m = html.match(
    /xapi\.mmareg\.com\/api\/v2\/bkfc\/\?type=json&(?:amp;)?modifier=event-stats&(?:amp;)?id=(\d+)/i
  );
  if (!m) return null;
  return `${BKFC_STATS_ORIGIN}/api/v2/bkfc/?type=json&modifier=event-stats&id=${m[1]}`;
}

function extractEventJsonLd(html) {
  for (const m of html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1]);
      if (parsed && parsed["@type"] === "Event") return parsed;
    } catch {
      // Ignore malformed JSON-LD.
    }
  }
  return null;
}

function parseVisibleRecord(containerHtml) {
  const parts = [];
  for (const m of containerHtml.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    if (/w-condition-invisible|w-dyn-bind-empty/i.test(m[1])) continue;
    const v = text(m[2]);
    if (v) parts.push(v);
  }
  const joined = parts.join("").replace(/\s+/g, "");
  return /^\d+-\d+(?:-\d+)?$/.test(joined) ? joined : undefined;
}

function parseFightCardWrapper(block) {
  const redUuid = block.match(/data-AthleteRedUUID="([^"]+)"/i)?.[1]?.toLowerCase();
  const blueUuid = block.match(/data-AthleteBlueUUID="([^"]+)"/i)?.[1]?.toLowerCase();

  const headings = [...block.matchAll(/fight-card_heading[^>]*>([\s\S]*?)<\/h3>/gi)]
    .map((m) => text(m[1]))
    .filter(Boolean);
  const isChamp = headings.some((h) => /championship|title/i.test(h));
  const isMainLabel = headings.some((h) => /^main event$/i.test(h));
  const rawWeight =
    headings.find((h) => !/^(?:main event|co-main event|championship bout|featured bout|prelim)$/i.test(h)) ||
    "Catchweight";
  const weightClass = isChamp && !/title/i.test(rawWeight) ? `${rawWeight} Title` : rawWeight;

  // Fighter names & headshots come from the two `.fight-card_headshot` links.
  const headshots = [...block.matchAll(
    /data-event-label="([^"]+)"[^>]*class="fight-card_headshot[^"]*"[^>]*>([\s\S]*?)<\/a>/gi
  )].map((m) => {
    const rawName = decode(m[1]).trim();
    const imgs = [...m[2].matchAll(/<img\b([^>]*)>/gi)];
    const validImg = imgs.find((im) => !/w-condition-invisible/i.test(im[1]));
    const src = validImg?.[1].match(/\bsrc="([^"]+)"/i)?.[1];
    const photo = src && !/TBA-\d+x\d+/i.test(src) ? src : undefined;
    return { name: titleCase(rawName), photo };
  });

  if (headshots.length < 2) {
    // Fallback to `.fight-card_name` elements.
    const names = [...block.matchAll(/fight-card_name[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => titleCase(text(m[1])))
      .filter(Boolean);
    if (names.length < 2) return null;
    while (headshots.length < 2) headshots.push({ name: names[headshots.length], photo: undefined });
  }

  // W - L - D career records
  let records = [undefined, undefined];
  const recordItem = block.match(
    /<li\s+class="fight-card_list-item"[^>]*>([\s\S]*?W[\s\S]*?L[\s\S]*?D[\s\S]*?)<\/li>/i
  )?.[1];
  if (recordItem) {
    const cols = [...recordItem.matchAll(/<div[^>]*class="display-inlineflex"[^>]*>([\s\S]*?)<\/div>/gi)];
    if (cols.length >= 2) {
      records = [parseVisibleRecord(cols[0][1]), parseVisibleRecord(cols[1][1])];
    }
  }

  // Champion belt icons (visible when fighter holds the belt)
  const belts = [...block.matchAll(/<img[^>]*class="([^"]*fight-card_belt[^"]*)"/gi)]
    .map((m) => !/w-condition-invisible/i.test(m[1]));

  // Odds (only when present and numeric)
  const oddsA = text(block.match(/class="paragraph-6"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "");
  const oddsB = text(block.match(/class="paragraph-7"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "");

  return {
    redUuid,
    blueUuid,
    weightClass,
    isChamp,
    isMainLabel,
    fighters: [0, 1].map((i) => ({
      id: i === 0 ? redUuid : blueUuid,
      name: headshots[i].name || "TBA",
      shortName: shortName(headshots[i].name || "TBA"),
      flag: undefined,
      country: undefined,
      photo: headshots[i].photo,
      record: records[i],
      rank: belts[i] ? "C" : undefined,
      odds: /^[+-]\d+$/.test(i === 0 ? oddsA : oddsB) ? (i === 0 ? oddsA : oddsB) : undefined,
      winner: false,
    })),
  };
}

function formatStatsDetail(bout) {
  const method = String(bout.WinMethod || "").trim();
  const round = bout.RoundEnded ? `R${bout.RoundEnded}` : "";
  const time = String(bout.RoundEndedTime || "").trim();
  const rt = [round, time].filter(Boolean).join(" ");
  return [method, rt].filter(Boolean).join(" · ") || "Final";
}

/**
 * Parse a BKFC event page HTML (optionally enriched with official xapi JSON stats)
 * into the normalized MmaEvent shape.
 */
export function parseBkfcEventPage(html, url, statsJson = null, now = Date.now()) {
  const ld = extractEventJsonLd(html);
  const estDateRaw = text(html.match(/data-event-date-est[^>]*>([\s\S]*?)<\//i)?.[1] ?? "");
  const schemaStart = typeof ld?.startDate === "string" && /T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(ld.startDate)
    ? Date.parse(ld.startDate)
    : NaN;
  const date =
    parseRafDate(estDateRaw) ||
    (Number.isFinite(schemaStart) ? new Date(schemaStart).toISOString() : parseRafDate(ld?.startDate || "")) ||
    (statsJson?.EventDate
      ? parseRafDate(
          `${statsJson.EventDate.replace(/^[A-Za-z]+\s+/, "")} ${statsJson.EventTimeStart ? "8:00 PM" : ""}`
        )
      : undefined);
  if (!date) return null;

  const startMs = Date.parse(date);
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop() || "bkfc";

  const chunks = html.split(/class="fight-card_wrapper"/i);
  const cards = [];
  for (let i = 1; i < chunks.length; i++) {
    // Re-attach the opening tag attributes that precede `class="fight-card_wrapper"`.
    const prev = chunks[i - 1];
    const openIdx = prev.lastIndexOf("<div");
    const openAttrs = openIdx >= 0 ? prev.slice(openIdx) : "";
    const parsed = parseFightCardWrapper(`${openAttrs}class="fight-card_wrapper"${chunks[i]}`);
    if (parsed) cards.push(parsed);
  }

  // Index optional xapi stats bouts by UUID pair (and fighter names fallback).
  const statsBouts = statsJson?.Bouts ? Object.values(statsJson.Bouts) : [];
  const byUuids = new Map();
  const byNames = new Map();
  for (const sb of statsBouts) {
    if (!sb) continue;
    const rId = String(sb.AthleteRedUUID || "").toLowerCase();
    const bId = String(sb.AthleteBlueUUID || "").toLowerCase();
    if (rId && bId) {
      byUuids.set(`${rId}|${bId}`, sb);
      byUuids.set(`${bId}|${rId}`, sb);
    }
    const rName = `${sb.RedFirstName || ""} ${sb.RedLastName || ""}`.trim().toLowerCase();
    const bName = `${sb.BlueFirstName || ""} ${sb.BlueLastName || ""}`.trim().toLowerCase();
    if (rName && bName) {
      byNames.set(`${rName}|${bName}`, sb);
      byNames.set(`${bName}|${rName}`, sb);
    }
  }

  if (!cards.length) return null;

  const started = startMs <= now;
  const expired = now - startMs >= 12 * 60 * 60 * 1000;
  const eventCompleted = Boolean(statsJson?.EventComplete);
  const baseState = eventCompleted || (started && expired) ? "post" : started ? "in" : "pre";

  const fights = cards.map((card, index) => {
    const sb =
      (card.redUuid && card.blueUuid && byUuids.get(`${card.redUuid}|${card.blueUuid}`)) ||
      byNames.get(`${card.fighters[0].name.toLowerCase()}|${card.fighters[1].name.toLowerCase()}`);

    let state = baseState;
    let detail = "";
    let rounds = 5;
    if (sb) {
      rounds = Number(sb.TotalRounds || rounds);
      const redRes = String(sb.RedResult || "").toLowerCase();
      const blueRes = String(sb.BlueResult || "").toLowerCase();
      const swapped =
        card.redUuid &&
        sb.AthleteBlueUUID &&
        card.redUuid === String(sb.AthleteBlueUUID).toLowerCase();
      const res0 = swapped ? blueRes : redRes;
      const res1 = swapped ? redRes : blueRes;
      const decided = Boolean(res0 || res1 || sb.LoggingComplete || sb.WinMethod);
      if (decided) {
        state = "post";
        card.fighters[0].winner = res0 === "win";
        card.fighters[1].winner = res1 === "win";
        detail = formatStatsDetail(sb);
      }
    }

    return {
      id: `${slug}-${sb?.BoutID ?? index}`,
      weightClass: card.weightClass,
      state,
      date,
      detail: state === "post" ? detail || "Final" : "",
      fighters: card.fighters,
      isMain: card.isMainLabel,
      rounds,
    };
  });

  if (!fights.some((f) => f.isMain)) fights[0].isMain = true;

  const allDecided = fights.every((f) => f.state === "post");
  const state =
    eventCompleted || allDecided || (started && expired)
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

  const rawName = decode(ld?.name || statsJson?.EventName || slug.replace(/-/g, " "))
    .replace(/\s*\(Live\)\s*$/i, "")
    .trim();
  const name = titleCase(rawName);
  const shortMatch = name.match(/^(BKFC\s+(?:Fight Night(?:\s+[A-Za-z]+)?|\d+)|KnuckleMania\s+[IVX]+|BKFSea[^:|-]*)/i);
  const shortTitle = shortMatch ? shortMatch[1].trim() : name;

  const venueName = statsJson?.EventVenue || undefined;
  const cityRaw = decode(ld?.location?.name || "").trim();
  const city = cityRaw ? titleCase(cityRaw) : undefined;
  const country = statsJson?.EventCountry || undefined;

  return {
    id: slug,
    name,
    shortName: shortTitle,
    date,
    state,
    url,
    venue: venueName || city || country ? { name: venueName, city, country } : undefined,
    broadcast: "BKFC+ / DAZN",
    fights,
  };
}

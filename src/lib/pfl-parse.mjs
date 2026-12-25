// Parser for Professional Fighters League (pflmma.com), shared between the
// Node build scraper and browser live loader.
// Base event cards, dates, venues, bouts and winners live in the page's
// application/ld+json SportsEvent @graph (plain GET); the build scraper
// optionally enriches each card with headshots, country flags, weight classes
// and exact round/time from PFL's SMT v2 & fight-card endpoints.

export const PFL_ORIGIN = "https://pflmma.com";

const SUFFIX_RE = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i;

function decode(value = "") {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#(?:x27|0?39);/gi, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

const clean = (s) => typeof s === "string" ? decode(s).replace(/\s+/g, " ").trim() : "";

function shortName(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && SUFFIX_RE.test(parts[parts.length - 1])) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] || name;
}

/** Pull recent PFL event URLs from https://pflmma.com/events (top of listing = latest). */
export function parsePflListing(html, limit = 16) {
  const seen = new Set();
  const out = [];
  for (const m of html.matchAll(/href="(https:\/\/pflmma\.com\/event\/[a-z0-9-]+)"/gi)) {
    const url = m[1];
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= limit) break;
  }
  return out;
}

function extractSportsEvent(html) {
  for (const m of html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1]);
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
          ? parsed["@graph"]
          : [parsed];
      const ev = items.find((x) => x && x["@type"] === "SportsEvent");
      if (ev) return ev;
    } catch {
      // Ignore malformed JSON-LD.
    }
  }
  return null;
}

function parseVenueString(raw = "", locality = "") {
  const text = clean(raw);
  if (!text && !locality) return undefined;
  const parts = text.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 3) {
    return { name: parts[0], city: parts[1], country: parts.slice(2).join(", ") };
  }
  if (parts.length === 2) {
    return { name: parts[0], city: parts[1], country: undefined };
  }
  return { name: text || undefined, city: clean(locality) || undefined, country: undefined };
}

/**
 * Parse a PFL event page HTML via its embedded JSON-LD SportsEvent graph.
 */
export function parsePflEventPage(html, url, now = Date.now()) {
  const ev = extractSportsEvent(html);
  if (!ev?.startDate) return null;
  const startMs = Date.parse(ev.startDate);
  if (!Number.isFinite(startMs)) return null;
  const eventIso = new Date(startMs).toISOString();

  const subs = Array.isArray(ev.subEvent) ? ev.subEvent : [];
  if (!subs.length) return null;

  const slug = new URL(url).pathname.split("/").filter(Boolean).pop() || "pfl";
  const started = startMs <= now;
  const expired = now - startMs >= 12 * 60 * 60 * 1000;
  const baseState = started && expired ? "post" : started ? "in" : "pre";

  const fights = [];
  for (let i = 0; i < subs.length; i++) {
    const sub = subs[i];
    const comps = Array.isArray(sub?.competitor) ? sub.competitor : [];
    let nameA = clean(comps[0]?.name);
    let nameB = clean(comps[1]?.name);
    if (!nameA || !nameB) {
      const parts = clean(sub?.name).split(/\s+vs\.?\s+/i);
      nameA = nameA || parts[0] || "";
      nameB = nameB || parts[1] || "";
    }
    if (!nameA || !nameB) continue;

    const desc = clean(sub?.description);
    const winMatch = desc.match(/^Winner:\s*(.+?)(?:\s+by\s+(.+))?$/i);
    const winnerName = winMatch?.[1]?.trim().toLowerCase();
    const method = winMatch?.[2]?.trim() || "";
    const drawOrNc = /\b(?:draw|no contest)\b/i.test(desc);
    const decided = Boolean(winMatch || drawOrNc);
    const state = decided ? "post" : baseState;
    const boutStart = Number.isFinite(Date.parse(sub?.startDate))
      ? new Date(Date.parse(sub.startDate)).toISOString()
      : eventIso;
    const idSuffix = String(sub?.["@id"] || "").split("#fight-")[1] || String(i);

    fights.push({
      id: `${slug}-${idSuffix}`,
      weightClass: "MMA",
      state,
      date: boutStart,
      detail: state === "post" ? method || (drawOrNc ? desc : "Final") : "",
      fighters: [
        {
          id: undefined,
          name: nameA,
          shortName: shortName(nameA),
          flag: undefined,
          country: undefined,
          photo: undefined,
          record: undefined,
          rank: undefined,
          odds: undefined,
          winner: Boolean(winnerName && winnerName === nameA.toLowerCase()),
        },
        {
          id: undefined,
          name: nameB,
          shortName: shortName(nameB),
          flag: undefined,
          country: undefined,
          photo: undefined,
          record: undefined,
          rank: undefined,
          odds: undefined,
          winner: Boolean(winnerName && winnerName === nameB.toLowerCase()),
        },
      ],
      isMain: fights.length === 0,
      rounds: fights.length === 0 ? 5 : 3,
    });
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

  const name = clean(ev.name) || slug.toUpperCase().replace(/-/g, " ");
  const venue = parseVenueString(
    ev.location?.name || ev.description,
    ev.location?.address?.addressLocality
  );

  return {
    id: slug,
    name,
    shortName: name,
    date: eventIso,
    state,
    url,
    venue,
    broadcast: undefined,
    fights,
  };
}

/**
 * Parse fighter headshots, flags and countries out of PFL's fight-card HTML
 * fragment keyed by normalized fighter slug/name, then merge with SMT v2 JSON.
 */
export function enrichPflEvent(event, smtBouts = [], fightCardHtml = "") {
  if (!event) return null;

  // Map fighter media from fight-card HTML by slug (`taylor-lapilus`) and surname.
  const mediaBySlug = new Map();
  const chunks = fightCardHtml.split(/href="https:\/\/pflmma\.com\/fighter\//i).slice(1);
  for (const chunk of chunks) {
    const slug = chunk.match(/^([a-z0-9-]+)"/i)?.[1]?.toLowerCase();
    if (!slug) continue;
    const prev = mediaBySlug.get(slug) || {};
    const photo = chunk.slice(0, 500).match(/class="[^"]*fightcard-headshot[^"]*"[^>]*src="([^"]+)"/i)?.[1]
      || chunk.slice(0, 500).match(/src="([^"]*fighters\/headshots\/[^"]+)"/i)?.[1];
    const flag = chunk.slice(0, 1400).match(/src="([^"]*flags\/icons\/[^"]+)"/i)?.[1];
    const country = chunk.slice(0, 1400).match(/fightcard-stats-flag[^>]*>[\s\S]{0,60}<h6[^>]*>([^<]+)<\/h6>/i)?.[1];
    if (photo) prev.photo = photo;
    if (flag) prev.flag = flag;
    if (country) prev.country = clean(country);
    mediaBySlug.set(slug, prev);
  }

  // Index SMT v2 bouts by normalized fighter-name pair.
  const smtByPair = new Map();
  if (Array.isArray(smtBouts)) {
    for (const b of smtBouts) {
      const n1 = clean(b?.fighter1_stats?.fighter_name).toLowerCase();
      const n2 = clean(b?.fighter2_stats?.fighter_name).toLowerCase();
      if (n1 && n2) {
        smtByPair.set(`${n1}|${n2}`, b);
        smtByPair.set(`${n2}|${n1}`, b);
      }
    }
  }

  const slugify = (name) =>
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  for (const fight of event.fights) {
    const [a, b] = fight.fighters;
    for (const f of [a, b]) {
      const m = mediaBySlug.get(slugify(f.name));
      if (m) {
        if (m.photo && !f.photo) f.photo = m.photo;
        if (m.flag && !f.flag) f.flag = m.flag;
        if (m.country && !f.country) f.country = m.country;
      }
    }

    const sb = smtByPair.get(`${a.name.toLowerCase()}|${b.name.toLowerCase()}`);
    if (!sb) continue;
    if (sb.WeightClass) {
      fight.weightClass = clean(sb.WeightClass).replace(/\s*\(\d+\)\s*$/, "");
    }
    if (/title/i.test(fight.weightClass) || sb.MatchType === "main") {
      fight.rounds = Number(sb.MaxRounds || 5);
    } else if (sb.MaxRounds) {
      fight.rounds = Number(sb.MaxRounds);
    }
    const status = String(sb.Status || "").toLowerCase();
    if (status === "finished" || sb.WinnerResult) {
      fight.state = "post";
      const swapped = clean(sb.fighter2_stats?.fighter_name).toLowerCase() === a.name.toLowerCase();
      const res = String(sb.WinnerResult || "").toLowerCase();
      if (res === "red" || res === "blue") {
        a.winner = swapped ? res === "blue" : res === "red";
        b.winner = swapped ? res === "red" : res === "blue";
      }
      const method = clean(sb.WinBy);
      const rt = clean(sb.RoundTime);
      fight.detail = [method, rt].filter(Boolean).join(" · ") || fight.detail || "Final";
    } else if (status === "live" || status === "in_progress") {
      fight.state = "in";
    }
  }

  if (event.fights.some((f) => f.state === "in")) {
    event.state = "in";
  } else if (event.fights.every((f) => f.state === "post")) {
    event.state = "post";
  }
  return event;
}

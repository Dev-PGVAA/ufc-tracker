// Parser for OKTAGON MMA (oktagonmma.com), shared between the Node build
// scraper and browser live loader. Reads the server-rendered Next.js
// __NEXT_DATA__ dehydrated React Query cache directly — no DOMParser needed.

export const OKTAGON_ORIGIN = "https://oktagonmma.com";

const SUFFIX_RE = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i;

const RESULT_LABELS = {
  DEC: "Decision",
  UD: "Unanimous Decision",
  SD: "Split Decision",
  MD: "Majority Decision",
  KO: "KO",
  TKO: "TKO",
  SUB: "Submission",
  DQ: "DQ",
  RSC: "TKO",
  DRAW: "Draw",
  NC: "No Contest",
};

let regionFormatter;
try {
  regionFormatter = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  regionFormatter = null;
}

function countryName(code) {
  if (!code || typeof code !== "string") return undefined;
  const trimmed = code.trim().toUpperCase();
  if (trimmed.length === 2 && regionFormatter) {
    try {
      return regionFormatter.of(trimmed) || trimmed;
    } catch {
      return trimmed;
    }
  }
  return code.trim() || undefined;
}

function shortName(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && SUFFIX_RE.test(parts[parts.length - 1])) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] || name;
}

function pickLocalized(value) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object") {
    return String(
      value.en || value.cs || value.de || value.sk || value.pl || Object.values(value)[0] || ""
    ).trim();
  }
  return "";
}

function extractNextData(html) {
  const m = html.match(/<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/**
 * Pull canonical English event URLs (upcoming + latest past) from
 * https://oktagonmma.com/en/events/.
 */
export function parseOktagonListing(html, { maxUpcoming = 12, maxPast = 14 } = {}) {
  const data = extractNextData(html);
  const queries = data?.props?.pageProps?.dehydratedState?.queries;
  if (!Array.isArray(queries)) return [];

  const upcoming = [];
  const past = [];
  for (const q of queries) {
    const d = q?.state?.data;
    if (Array.isArray(d)) {
      for (const item of d) {
        if (item?.slug) upcoming.push(item.slug);
      }
    } else if (d && Array.isArray(d.pages)) {
      for (const page of d.pages) {
        if (!Array.isArray(page)) continue;
        for (const item of page) {
          if (item?.slug) past.push(item.slug);
        }
      }
    }
  }

  const seen = new Set();
  const urls = [];
  for (const slug of [...upcoming.slice(0, maxUpcoming), ...past.slice(0, maxPast)]) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    urls.push(`${OKTAGON_ORIGIN}/en/events/${slug}/`);
  }
  return urls;
}

function parseRecord(scores) {
  const pro = scores?.MMA_PROFI;
  const pick =
    pro && (pro.wins || pro.losses || pro.draws) ? pro : scores?.MMA_AMATEUR;
  if (!pick) return undefined;
  const w = Number(pick.wins ?? 0);
  const l = Number(pick.losses ?? 0);
  const d = Number(pick.draws ?? 0);
  if (w + l + d === 0) return undefined;
  return `${w}-${l}-${d}`;
}

function parseRank(fighter, weightClassId) {
  if (fighter.champion || fighter.interimChampion) return "C";
  const rankings = Array.isArray(fighter.rankings) ? fighter.rankings : [];
  const match =
    rankings.find((r) => r?.type === "OFFICIAL" && r?.weightClass?.id === weightClassId) ??
    rankings.find((r) => r?.type === "OFFICIAL");
  const pos = match?.position;
  return Number.isFinite(pos) && pos > 0 ? `#${pos}` : undefined;
}

function buildFighter(f, winner, weightClassId) {
  const full = [f?.firstName, f?.lastName].filter(Boolean).join(" ").trim() || "TBA";
  const photo =
    pickLocalized(f?.imageProfile?.url) ||
    pickLocalized(f?.imageHalfBody?.url) ||
    undefined;
  return {
    id: f?.id != null ? String(f.id) : undefined,
    name: full,
    shortName: shortName(full),
    flag: undefined,
    country: countryName(f?.nationality),
    photo: photo || undefined,
    record: parseRecord(f?.scores),
    rank: f ? parseRank(f, weightClassId) : undefined,
    odds: undefined,
    winner,
  };
}

function formatFinish(fight) {
  const result = String(fight.result ?? "").toUpperCase();
  const type = String(fight.resultType ?? "").toUpperCase();
  let label = RESULT_LABELS[type] || (type ? type : "");
  if (result.includes("DRAW") && !/draw/i.test(label)) {
    label = label ? `Draw · ${label}` : "Draw";
  } else if ((result === "NO_CONTEST" || result === "NC") && !/no contest/i.test(label)) {
    label = "No Contest";
  }
  const roundNum = fight.round ?? (type === "DEC" ? fight.numRounds : undefined);
  const roundTime = [
    roundNum ? `R${roundNum}` : "",
    fight.time ? String(fight.time).trim() : "",
  ]
    .filter(Boolean)
    .join(" ");
  return [label, roundTime].filter(Boolean).join(" · ") || "Final";
}

/**
 * Parse an OKTAGON MMA event page HTML into the normalized MmaEvent shape.
 */
export function parseOktagonEventPage(html, url, now = Date.now()) {
  const data = extractNextData(html);
  const queries = data?.props?.pageProps?.dehydratedState?.queries;
  if (!Array.isArray(queries)) return null;

  const detail = queries.find((q) => q?.queryKey?.[1] === "detail")?.state?.data;
  const sections = queries.find((q) => q?.queryKey?.[1] === "fightCard")?.state?.data;
  if (!detail || !Array.isArray(sections)) return null;

  const startMs = Date.parse(detail.startDate);
  if (!Number.isFinite(startMs)) return null;
  const eventIso = new Date(startMs).toISOString();

  const rawFights = [];
  for (const section of sections) {
    if (!Array.isArray(section?.fights)) continue;
    for (const fight of section.fights) {
      if (!fight || fight.cancelled || !fight.fighter1 || !fight.fighter2) continue;
      rawFights.push(fight);
    }
  }
  if (!rawFights.length) return null;

  const slug = detail.slug || new URL(url).pathname.split("/").filter(Boolean).pop() || "oktagon";
  const allFinished = rawFights.every(
    (f) => f.liveStatus === "finished" || Boolean(f.result)
  );
  const anyLive = rawFights.some(
    (f) => f.liveStatus === "live" || f.liveStatus === "in_progress"
  );
  const started = startMs <= now;
  const expired = now - startMs >= 12 * 60 * 60 * 1000;
  const eventState =
    allFinished || (started && expired)
      ? "post"
      : anyLive || started || rawFights.some((f) => Boolean(f.result))
        ? "in"
        : "pre";

  const fights = rawFights.map((fight, index) => {
    const wcObj = fight.weightClass;
    let weightClass =
      (typeof wcObj === "object" ? wcObj?.title : String(wcObj || ""))?.trim() ||
      "Catchweight";
    if (fight.titleFight && !/title/i.test(weightClass)) {
      weightClass = `${weightClass} Title`;
    }
    const result = String(fight.result ?? "").toUpperCase();
    const decided = fight.liveStatus === "finished" || Boolean(result);
    const live = fight.liveStatus === "live" || fight.liveStatus === "in_progress";
    const state = decided ? "post" : live ? "in" : eventState;
    const wcId = typeof wcObj === "object" ? wcObj?.id : undefined;

    return {
      id: `${slug}-${fight.id ?? index}`,
      weightClass,
      state,
      date: eventIso,
      detail: state === "post" ? formatFinish(fight) : "",
      fighters: [
        buildFighter(fight.fighter1, result === "FIGHTER_1_WIN", wcId),
        buildFighter(fight.fighter2, result === "FIGHTER_2_WIN", wcId),
      ],
      isMain: index === 0,
      rounds: Number(fight.scheduledRounds || fight.numRounds || (fight.titleFight ? 5 : 3)),
    };
  });

  const title = pickLocalized(detail.title) || slug.toUpperCase().replace(/-/g, " ");
  const shortTitle =
    pickLocalized(detail.shortTitle) || title.split(":")[0].trim() || title;
  const loc = detail.location;
  const venue = loc
    ? {
        name: pickLocalized(loc.name) || undefined,
        city: pickLocalized(loc.city) || undefined,
        country: countryName(loc.country),
      }
    : undefined;

  return {
    id: slug,
    name: title,
    shortName: shortTitle,
    date: eventIso,
    state: fights.some((f) => f.state === "in") ? "in" : eventState,
    url,
    venue: venue && (venue.name || venue.city || venue.country) ? venue : undefined,
    broadcast: "OKTAGON.TV",
    fights,
  };
}

import type { Fight, Fighter, FightState, MmaEvent } from "@/types";

// ESPN's unofficial public sports API. It sends `access-control-allow-origin: *`,
// so the browser can call it directly — no backend, no API key.
const BASE = "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard";

// Bump the version suffix whenever the normalized shape changes — it invalidates
// any cache written by an older build that lacks the new fields.
const CACHE_KEY = "ufc-tracker:events:v4";

// How many seasons back to load (current year + this many previous years).
const SEASONS_BACK = 2;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface CacheEntry {
  savedAt: number;
  events: MmaEvent[];
}

// --- raw payload shapes (only the fields we actually read) -------------------

interface RawAthlete {
  id?: string;
  fullName?: string;
  displayName?: string;
  shortName?: string;
  headshot?: { href?: string };
  flag?: { href?: string; alt?: string };
}
interface RawCompetitor {
  id?: string;
  order?: number;
  winner?: boolean;
  athlete?: RawAthlete;
  records?: { summary?: string }[];
}
interface RawStatusType {
  state?: string;
  detail?: string;
  shortDetail?: string;
}
interface RawCompetition {
  id?: string;
  date?: string;
  type?: { abbreviation?: string };
  format?: { regulation?: { periods?: number } };
  venue?: { fullName?: string; address?: { city?: string; country?: string } };
  broadcast?: string;
  broadcasts?: { names?: string[] }[];
  status?: { type?: RawStatusType };
  competitors?: RawCompetitor[];
}
interface RawEvent {
  id?: string;
  date?: string;
  name?: string;
  shortName?: string;
  status?: { type?: RawStatusType };
  competitions?: RawCompetition[];
  links?: { rel?: string[]; href?: string }[];
}
interface RawPayload {
  events?: RawEvent[];
}

// --- normalization -----------------------------------------------------------

function toState(raw?: string): FightState {
  if (raw === "in") return "in";
  if (raw === "post") return "post";
  return "pre";
}

/** ESPN serves athlete headshots at a predictable path keyed by athlete id. */
function headshotUrl(id?: string): string | undefined {
  if (!id) return undefined;
  return `https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`;
}

function normalizeFighter(c: RawCompetitor): Fighter {
  const a = c.athlete ?? {};
  // The competitor id is the athlete id (uid "s:3301~a:<id>").
  const id = a.id || c.id;
  return {
    id,
    name: a.displayName || a.fullName || "TBA",
    shortName: a.shortName || a.displayName || "TBA",
    flag: a.flag?.href,
    country: a.flag?.alt,
    photo: a.headshot?.href || headshotUrl(id),
    record: c.records?.[0]?.summary,
    winner: Boolean(c.winner),
  };
}

/** Pull last names out of "Fiziev vs. Torres" so we can flag the headline bout. */
function headlineTokens(eventName: string): string[] {
  const title = eventName.includes(":")
    ? eventName.slice(eventName.indexOf(":") + 1)
    : eventName;
  return title
    .split(/\bvs\.?\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function fightMatchesHeadline(fight: Fight, tokens: string[]): boolean {
  if (tokens.length < 2) return false;
  const haystack = fight.fighters
    .map((f) => f.name.toLowerCase())
    .join(" | ");
  return tokens.every((t) => {
    const last = t.split(/\s+/).pop() ?? t;
    return haystack.includes(last);
  });
}

function normalizeFight(comp: RawCompetition): Fight {
  const competitors = (comp.competitors ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const a = competitors[0] ?? {};
  const b = competitors[1] ?? {};
  const st = comp.status?.type;
  return {
    id: comp.id ?? crypto.randomUUID(),
    weightClass: comp.type?.abbreviation || "Catchweight",
    date: comp.date || "",
    state: toState(st?.state),
    detail: st?.detail || st?.shortDetail || "",
    fighters: [normalizeFighter(a), normalizeFighter(b)],
    isMain: false,
    rounds: comp.format?.regulation?.periods ?? 3,
  };
}

function normalizeEvent(ev: RawEvent): MmaEvent {
  const comp0 = ev.competitions?.[0];
  const venueRaw = comp0?.venue;
  const eventDate = ev.date || new Date().toISOString();
  const fights = (ev.competitions ?? []).map(normalizeFight);
  // Fall back to the event start when a bout has no time of its own.
  for (const f of fights) if (!f.date) f.date = eventDate;

  const tokens = headlineTokens(ev.name || ev.shortName || "");
  const mainIdx = fights.findIndex((f) => fightMatchesHeadline(f, tokens));
  if (mainIdx >= 0) {
    fights[mainIdx].isMain = true;
    // Headline bout first, rest keep relative order.
    const [main] = fights.splice(mainIdx, 1);
    fights.unshift(main);
  } else if (fights.length > 0) {
    fights[0].isMain = true;
  }

  const broadcast =
    comp0?.broadcast || comp0?.broadcasts?.[0]?.names?.[0] || undefined;

  const eventLink = ev.links?.find((l) => l.rel?.includes("event"))?.href;

  return {
    id: ev.id ?? crypto.randomUUID(),
    name: ev.name || ev.shortName || "UFC Event",
    shortName: ev.shortName || ev.name || "UFC",
    date: eventDate,
    state: toState(ev.status?.type?.state),
    url: eventLink || ev.links?.[0]?.href,
    venue: venueRaw
      ? {
          name: venueRaw.fullName,
          city: venueRaw.address?.city,
          country: venueRaw.address?.country,
        }
      : undefined,
    broadcast,
    fights,
  };
}

function normalize(payload: RawPayload): MmaEvent[] {
  return (payload.events ?? [])
    .map(normalizeEvent)
    .filter((e) => e.fights.length > 0)
    .sort((a, b) => +new Date(a.date) - +new Date(b.date));
}

// --- cache -------------------------------------------------------------------

function readCache(): CacheEntry | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CacheEntry;
  } catch {
    return null;
  }
}

function writeCache(events: MmaEvent[]): void {
  try {
    const entry: CacheEntry = { savedAt: Date.now(), events };
    localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Storage full or blocked — non-fatal, we just lose caching.
  }
}

// --- public API --------------------------------------------------------------

async function fetchSeason(year: number): Promise<MmaEvent[]> {
  const res = await fetch(`${BASE}?dates=${year}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`ESPN responded ${res.status}`);
  const payload = (await res.json()) as RawPayload;
  return normalize(payload);
}

export interface FightOdds {
  provider?: string;
  details?: string;
  moneylineA?: number;
  moneylineB?: number;
}

interface RawOddsTeam {
  moneyLine?: number;
  favorite?: boolean;
}
interface RawOddsItem {
  details?: string;
  provider?: { name?: string };
  awayTeamOdds?: RawOddsTeam;
  homeTeamOdds?: RawOddsTeam;
}

const ODDS_BASE = "https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc";

/**
 * Best-effort odds lookup. ESPN's free feed usually returns nothing, so this
 * resolves to null far more often than not — callers must handle the empty case.
 */
export async function fetchOdds(
  eventId: string,
  compId: string
): Promise<FightOdds | null> {
  try {
    const res = await fetch(
      `${ODDS_BASE}/events/${eventId}/competitions/${compId}/odds`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { count?: number; items?: RawOddsItem[] };
    const item = data.items?.[0];
    if (!item) return null;
    return {
      provider: item.provider?.name,
      details: item.details,
      moneylineA: item.awayTeamOdds?.moneyLine,
      moneylineB: item.homeTeamOdds?.moneyLine,
    };
  } catch {
    return null;
  }
}

export interface LoadResult {
  events: MmaEvent[];
  /** True when served from cache because the network request failed. */
  stale: boolean;
}

/**
 * Load the full UFC season. Uses a fresh cache when available, otherwise hits
 * the network, and falls back to any stale cache if the network fails — so the
 * site keeps working even when ESPN is unreachable.
 */
export async function loadEvents(): Promise<LoadResult> {
  const cached = readCache();
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return { events: cached.events, stale: false };
  }

  const year = new Date().getFullYear();
  const years = [year + 1, year];
  for (let i = 1; i <= SEASONS_BACK; i++) years.push(year - i);

  try {
    // Load every season in parallel, then merge + dedupe by event id.
    const batches = await Promise.all(
      years.map((y) => fetchSeason(y).catch(() => [] as MmaEvent[]))
    );
    const byId = new Map<string, MmaEvent>();
    for (const batch of batches) {
      for (const ev of batch) if (!byId.has(ev.id)) byId.set(ev.id, ev);
    }
    const events = Array.from(byId.values()).sort(
      (a, b) => +new Date(a.date) - +new Date(b.date)
    );

    if (events.length === 0) {
      if (cached) return { events: cached.events, stale: true };
      throw new Error("No events returned");
    }
    writeCache(events);
    return { events, stale: false };
  } catch (err) {
    if (cached) return { events: cached.events, stale: true };
    throw err;
  }
}

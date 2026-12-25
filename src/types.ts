// Normalized domain types shared across every promotion scraper and the UI.

export type FightState = "pre" | "in" | "post";

export interface Fighter {
  id?: string;
  name: string;
  shortName: string;
  /** Country flag image URL, when provided by the promotion site. */
  flag?: string;
  /** Country display name, from the flag's alt text. */
  country?: string;
  /** Headshot image URL (may 404 — render with a fallback). */
  photo?: string;
  /** Career record, e.g. "19-3-0". */
  record?: string;
  /** Divisional rank as shown on ufc.com: "#3" or "C" for the champion. */
  rank?: string;
  /** Moneyline odds string as listed, e.g. "-245" or "+200". */
  odds?: string;
  winner: boolean;
}

export interface Fight {
  id: string;
  weightClass: string;
  state: FightState;
  /** ISO start time of this specific bout (prelims start earlier than the main card). */
  date: string;
  /** Human status: "Final", a finish method, or scheduled time. */
  detail: string;
  /** Always two entries: [red corner, blue corner]. */
  fighters: [Fighter, Fighter];
  /** True for the headline bout of the event. */
  isMain: boolean;
  /** Whether this fight is part of the main card vs. prelims (best-effort). */
  rounds: number;
}

export interface EventVenue {
  name?: string;
  city?: string;
  country?: string;
}

export interface MmaEvent {
  id: string;
  name: string;
  shortName: string;
  /** ISO timestamp of the event start. */
  date: string;
  state: FightState;
  venue?: EventVenue;
  broadcast?: string;
  /** External event page (promotion site), used for the live link. */
  url?: string;
  fights: Fight[];
}

/** Result contract shared by every league loader. */
export interface LoadResult {
  events: MmaEvent[];
  /** True when served from cache/snapshot because the live source failed. */
  stale: boolean;
}

/** Initial saved data can render while a live refresh is still running. */
export interface LoadOptions {
  force?: boolean;
  onUpdate?: (result: LoadResult) => void;
}

import type { LoadOptions, LoadResult } from "@/types";
import { loadUfcEvents } from "@/lib/ufc";
import { loadPflEvents } from "@/lib/pfl";
import { loadOneEvents } from "@/lib/one";
import { loadOktagonEvents } from "@/lib/oktagon";
import { loadBkfcEvents } from "@/lib/bkfc";
import { loadRafEvents } from "@/lib/raf";

export const LEAGUE_ORDER = ["ufc", "pfl", "one", "oktagon", "bkfc", "raf"] as const;
export type LeagueId = (typeof LEAGUE_ORDER)[number];

export interface League {
  id: LeagueId;
  /** Short tab label. */
  label: string;
  /** Full promotion name, used in copy. */
  name: string;
  /** External events page for the nav "Live" fallback link. */
  eventsUrl: string;
  /** Loads (and caches) this league's events. */
  load: (options?: LoadOptions) => Promise<LoadResult>;
}

export const LEAGUES: Record<LeagueId, League> = {
  ufc: {
    id: "ufc",
    label: "UFC",
    name: "UFC",
    eventsUrl: "https://www.ufc.com/events",
    load: loadUfcEvents,
  },
  pfl: {
    id: "pfl",
    label: "PFL",
    name: "Professional Fighters League",
    eventsUrl: "https://pflmma.com/events",
    load: loadPflEvents,
  },
  one: {
    id: "one",
    label: "ONE",
    name: "ONE Championship",
    eventsUrl: "https://www.onefc.com/events/",
    load: loadOneEvents,
  },
  oktagon: {
    id: "oktagon",
    label: "OKTAGON",
    name: "OKTAGON MMA",
    eventsUrl: "https://oktagonmma.com/en/events/",
    load: loadOktagonEvents,
  },
  bkfc: {
    id: "bkfc",
    label: "BKFC",
    name: "Bare Knuckle Fighting Championship",
    eventsUrl: "https://www.bkfc.com/events",
    load: loadBkfcEvents,
  },
  raf: {
    id: "raf",
    label: "RAF",
    name: "Real American Freestyle",
    eventsUrl: "https://www.realamericanfreestyle.com/events-gallery",
    load: loadRafEvents,
  },
};

import type { LoadOptions, LoadResult } from "@/types";
import { loadUfcEvents } from "@/lib/ufc";
import { loadRafEvents } from "@/lib/raf";

// A league bundles everything that differs between the two tabs: its data
// source, the labels shown around the boards, and the external "watch/events"
// link. Everything else (components, layout) is shared and theme-driven.

export type LeagueId = "ufc" | "raf";

export interface League {
  id: LeagueId;
  /** Short tab label. */
  label: string;
  /** Full promotion name, used in copy. */
  name: string;
  /** data-theme value that swaps the CSS-variable palette. */
  theme: string;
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
    theme: "ufc",
    eventsUrl: "https://www.ufc.com/events",
    load: loadUfcEvents,
  },
  raf: {
    id: "raf",
    label: "RAF",
    name: "Real American Freestyle",
    theme: "raf",
    eventsUrl: "https://www.realamericanfreestyle.com/events-gallery",
    load: loadRafEvents,
  },
};

export const LEAGUE_ORDER: LeagueId[] = ["ufc", "raf"];

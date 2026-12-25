import { useEffect, useState } from "react";
import type { FightState, LoadOptions, LoadResult, MmaEvent } from "@/types";

export type LoadStatus = "loading" | "ready" | "error";

export interface EventsState {
  status: LoadStatus;
  events: MmaEvent[];
  stale: boolean;
  refreshing: boolean;
  error?: string;
}

/**
 * Loads a league's season once on mount (and whenever the loader changes), with
 * cache + graceful failure handling. The loader is injected so the same hook
 * drives both promotion scrapers.
 */
export function useEvents(
  load: (options?: LoadOptions) => Promise<LoadResult>
): EventsState & { reload: () => void } {
  const [state, setState] = useState<EventsState>({
    status: "loading",
    events: [],
    stale: false,
    refreshing: true,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({
      ...s,
      // Keep the current board visible during manual refreshes instead of
      // flashing back to the full-page loading skeleton.
      status: s.events.length > 0 ? "ready" : "loading",
      refreshing: true,
    }));

    const onUpdate = ({ events, stale }: LoadResult) => {
      if (!cancelled) {
        setState({ status: "ready", events, stale, refreshing: true });
      }
    };
    const onDone = ({ events, stale }: LoadResult) => {
      if (!cancelled) {
        setState({ status: "ready", events, stale, refreshing: false });
      }
    };

    load({ onUpdate, force: nonce > 0 })
      .then(onDone)
      .catch((err: unknown) => {
        if (cancelled) return;
        setState((s) =>
          s.events.length > 0
            ? { ...s, status: "ready", stale: true, refreshing: false }
            : {
                status: "error",
                events: [],
                stale: false,
                refreshing: false,
                error: err instanceof Error ? err.message : "Failed to load events",
              }
        );
      });

    return () => {
      cancelled = true;
    };
  }, [nonce, load]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}

// --- derived selectors -------------------------------------------------------

export const EVENT_LIVE_WINDOW_MS = 12 * 60 * 60 * 1000;

/**
 * An event stops being "upcoming" the moment it starts: either the feed marks
 * it live/finished, or its start time has passed (feeds don't always flip the
 * state right away). Started-but-unfinished cards land in `past` so they show
 * on the results board with whatever bout results exist so far.
 */
export function hasStarted(e: MmaEvent, now: number = Date.now()): boolean {
  return e.state !== "pre" || Date.parse(e.date) <= now;
}

/**
 * Reconcile a cached/snapshot event's stored state with wall-clock time so
 * expired snapshots don't display "Upcoming" on the results board or keep
 * pulsing "Live" days after an event ended.
 */
export function effectiveEventState(
  e: MmaEvent,
  now: number = Date.now()
): FightState {
  if (e.state === "post") return "post";
  const start = Date.parse(e.date);
  if (!Number.isFinite(start)) return e.state;
  if (now - start >= EVENT_LIVE_WINDOW_MS) return "post";
  if (e.state === "in" || start <= now) return "in";
  return "pre";
}

export function isCurrentlyLive(e: MmaEvent, now: number = Date.now()): boolean {
  return effectiveEventState(e, now) === "in";
}

export function splitEvents(events: MmaEvent[], now: number = Date.now()): {
  next?: MmaEvent;
  upcoming: MmaEvent[];
  past: MmaEvent[];
} {
  const upcoming = events
    .filter((e) => !hasStarted(e, now))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const past = events
    .filter((e) => hasStarted(e, now))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return { next: upcoming[0], upcoming, past };
}

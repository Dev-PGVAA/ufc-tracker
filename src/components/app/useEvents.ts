import { useEffect, useState } from "react";
import type { LoadResult, MmaEvent } from "@/types";

export type LoadStatus = "loading" | "ready" | "error";

export interface EventsState {
  status: LoadStatus;
  events: MmaEvent[];
  stale: boolean;
  error?: string;
}

/**
 * Loads a league's season once on mount (and whenever the loader changes), with
 * cache + graceful failure handling. The loader is injected so the same hook
 * drives both the live ESPN feed and the static RAF feed.
 */
export function useEvents(
  load: () => Promise<LoadResult>
): EventsState & { reload: () => void } {
  const [state, setState] = useState<EventsState>({
    status: "loading",
    events: [],
    stale: false,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, status: "loading" }));

    load()
      .then(({ events, stale }) => {
        if (cancelled) return;
        setState({ status: "ready", events, stale });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          events: [],
          stale: false,
          error: err instanceof Error ? err.message : "Failed to load events",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [nonce, load]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}

// --- derived selectors -------------------------------------------------------

/**
 * An event stops being "upcoming" the moment it starts: either the feed marks
 * it live/finished, or its start time has passed (feeds don't always flip the
 * state right away). Started-but-unfinished cards land in `past` so they show
 * on the results board with whatever bout results exist so far.
 */
function hasStarted(e: MmaEvent): boolean {
  return e.state !== "pre" || +new Date(e.date) <= Date.now();
}

export function splitEvents(events: MmaEvent[]): {
  next?: MmaEvent;
  upcoming: MmaEvent[];
  past: MmaEvent[];
} {
  const upcoming = events
    .filter((e) => !hasStarted(e))
    .sort((a, b) => +new Date(a.date) - +new Date(b.date));
  const past = events
    .filter(hasStarted)
    .sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return { next: upcoming[0], upcoming, past };
}

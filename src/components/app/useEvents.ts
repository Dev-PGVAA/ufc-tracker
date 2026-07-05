import { useEffect, useState } from "react";
import { loadEvents } from "@/lib/espn";
import type { MmaEvent } from "@/types";

export type LoadStatus = "loading" | "ready" | "error";

export interface EventsState {
  status: LoadStatus;
  events: MmaEvent[];
  stale: boolean;
  error?: string;
}

/** Loads the season once on mount, with cache + graceful failure handling. */
export function useEvents(): EventsState & { reload: () => void } {
  const [state, setState] = useState<EventsState>({
    status: "loading",
    events: [],
    stale: false,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, status: "loading" }));

    loadEvents()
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
  }, [nonce]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}

// --- derived selectors -------------------------------------------------------

export function splitEvents(events: MmaEvent[]): {
  next?: MmaEvent;
  upcoming: MmaEvent[];
  past: MmaEvent[];
} {
  const upcoming = events
    .filter((e) => e.state !== "post")
    .sort((a, b) => +new Date(a.date) - +new Date(b.date));
  const past = events
    .filter((e) => e.state === "post")
    .sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return { next: upcoming[0], upcoming, past };
}

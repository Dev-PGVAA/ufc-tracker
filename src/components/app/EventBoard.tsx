import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Fight, MmaEvent } from "@/types";
import { formatDate, formatTime } from "@/lib/format";
import { downloadEventIcs } from "@/lib/ics";
import { effectiveEventState, hasStarted } from "./useEvents";
import { FightRow } from "./FightRow";
import { FightDetail } from "./FightDetail";
import { useFavorites } from "./useFavorites";
import { StatePill } from "./ui";

function hasFavorite(event: MmaEvent, favorites: ReadonlySet<string>): boolean {
  if (favorites.size === 0) return false;
  return event.fights.some((f) => f.fighters.some((x) => favorites.has(x.name)));
}

function EventRailItem({
  event,
  active,
  starred,
  railLayoutId,
  onSelect,
}: {
  event: MmaEvent;
  active: boolean;
  starred: boolean;
  railLayoutId: string;
  onSelect: () => void;
}) {
  const main = event.fights.find((f) => f.isMain) ?? event.fights[0];
  return (
    <button
      onClick={onSelect}
      className={`relative w-full rounded-xl border px-4 py-3 text-left transition-colors ${
        active
          ? "border-white/15 bg-white/[0.06]"
          : "border-transparent bg-transparent hover:bg-white/[0.03]"
      }`}
    >
      {active && (
        <motion.span
          layoutId={railLayoutId}
          className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-blood"
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/40">
          {starred && (
            <svg viewBox="0 0 24 24" aria-label="Has followed fighters" className="h-3 w-3 text-gold" fill="currentColor">
              <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z" />
            </svg>
          )}
          {formatDate(event.date)}
        </span>
        <StatePill state={effectiveEventState(event)} />
      </div>
      <p className="mt-1 truncate text-sm font-semibold text-white/90">
        {event.shortName}
      </p>
      <p className="mt-0.5 truncate text-[11px] text-white/35">
        {main.fighters[0].name} vs {main.fighters[1].name}
      </p>
    </button>
  );
}

function matchesQuery(event: MmaEvent, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  if (event.name.toLowerCase().includes(needle)) return true;
  if (event.shortName.toLowerCase().includes(needle)) return true;
  if (event.venue?.city?.toLowerCase().includes(needle)) return true;
  return event.fights.some((f) =>
    f.fighters.some((x) => x.name.toLowerCase().includes(needle))
  );
}

export function EventBoard({
  events,
  emptyLabel,
  searchable = false,
  selectedId: controlledId,
  onSelectId,
}: {
  events: MmaEvent[];
  emptyLabel: string;
  searchable?: boolean;
  /** When provided, selection is controlled by the parent (e.g. the calendar). */
  selectedId?: string;
  onSelectId?: (id: string) => void;
}) {
  const railLayoutId = `rail-active-${useId()}`;
  const [query, setQuery] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [internalId, setInternalId] = useState(events[0]?.id);
  const [openFight, setOpenFight] = useState<Fight | null>(null);
  const favorites = useFavorites();

  const selectedId = controlledId ?? internalId;
  const selectId = (id: string) => {
    setInternalId(id);
    onSelectId?.(id);
  };

  // Only reset filters when a parent-driven selection (e.g. from the calendar
  // or hero button) targets an event hidden by the active filter — clicking a
  // search result in the rail keeps the user's query intact.
  useEffect(() => {
    if (!controlledId) return;
    const target = events.find((e) => e.id === controlledId);
    if (!target) return;
    if (query && !matchesQuery(target, query)) setQuery("");
    if (favOnly && favorites.size > 0 && !hasFavorite(target, favorites)) {
      setFavOnly(false);
    }
  }, [controlledId, events]);

  const filtered = searchable
    ? events.filter(
        (e) =>
          matchesQuery(e, query) &&
          (!favOnly || favorites.size === 0 || hasFavorite(e, favorites))
      )
    : events;
  const selected =
    filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? events[0];

  useEffect(() => {
    setOpenFight(null);
  }, [selected?.id]);

  if (events.length === 0 || !selected) {
    return (
      <div className="card-surface grid place-items-center px-6 py-16 text-center text-sm text-white/40">
        {emptyLabel}
      </div>
    );
  }

  const place = [selected.venue?.city, selected.venue?.country]
    .filter(Boolean)
    .join(", ");
  const isUpcoming = !hasStarted(selected);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[260px_minmax(0,1fr)]">
      {/* Event rail */}
      <div className="card-surface flex max-h-[420px] flex-col p-2 xl:max-h-[560px]">
        {searchable && (
          <div className="mb-2 shrink-0 px-1">
            {/* The icon centers against this inner wrapper (input only) so the
                favorites chip below can't push it off-center. */}
            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" strokeLinecap="round" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search fighter or event"
                placeholder="Search fighter or event…"
                className="w-full rounded-lg border border-white/10 bg-ink-900/60 py-2 pl-9 pr-8 text-sm text-white/90 outline-none placeholder:text-white/30 focus:border-blood/50"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-white/40 transition-colors hover:text-white"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>
            {favorites.size > 0 && (
              <button
                onClick={() => setFavOnly((v) => !v)}
                aria-pressed={favOnly}
                className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  favOnly
                    ? "border-gold/40 bg-gold/15 text-gold"
                    : "border-white/10 text-white/40 hover:text-gold"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor">
                  <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z" />
                </svg>
                Followed fighters only
              </button>
            )}
          </div>
        )}
        <div className="flex flex-col gap-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-white/35">
              {query
                ? `No matches for “${query}”.`
                : "No cards with followed fighters."}
            </p>
          ) : (
            filtered.map((e) => (
              <EventRailItem
                key={e.id}
                event={e}
                active={e.id === selected?.id}
                starred={hasFavorite(e, favorites)}
                railLayoutId={railLayoutId}
                onSelect={() => selectId(e.id)}
              />
            ))
          )}
        </div>
      </div>

      {/* Detail panel */}
      <div className="card-surface overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="p-3 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/5 pb-5">
              <div>
                <h3 className="font-display text-2xl font-extrabold uppercase leading-tight tracking-wide sm:text-3xl">
                  {selected.name}
                </h3>
                <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/45">
                  <span>{formatDate(selected.date)}</span>
                  <span className="h-1 w-1 rounded-full bg-white/20" />
                  <span>{formatTime(selected.date)}</span>
                  {place && (
                    <>
                      <span className="h-1 w-1 rounded-full bg-white/20" />
                      <span>{place}</span>
                    </>
                  )}
                  {selected.broadcast && (
                    <>
                      <span className="h-1 w-1 rounded-full bg-white/20" />
                      <span className="text-gold">{selected.broadcast}</span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isUpcoming && (
                  <button
                    onClick={() => downloadEventIcs(selected)}
                    title="Add to calendar (.ics)"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-[11px] font-semibold text-white/55 transition-colors hover:border-gold/40 hover:text-gold"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="5" width="18" height="16" rx="2" />
                      <path d="M8 3v4M16 3v4M3 10h18M12 13v5M9.5 15.5h5" strokeLinecap="round" />
                    </svg>
                    Calendar
                  </button>
                )}
                <span className="rounded-full border border-white/10 px-3 py-1 text-[11px] font-semibold text-white/55">
                  {selected.fights.length} bouts
                </span>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {selected.fights.map((f, i) => (
                <FightRow key={f.id} fight={f} index={i} onSelect={setOpenFight} />
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {openFight && (
          <FightDetail
            fight={openFight}
            event={selected}
            onClose={() => setOpenFight(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

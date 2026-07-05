import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Fight, MmaEvent } from "@/types";
import { formatDate, formatTime } from "@/lib/format";
import { FightRow } from "./FightRow";
import { FightDetail } from "./FightDetail";
import { StatePill } from "./ui";

function EventRailItem({
  event,
  active,
  onSelect,
}: {
  event: MmaEvent;
  active: boolean;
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
          layoutId="rail-active"
          className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-blood"
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/40">
          {formatDate(event.date)}
        </span>
        <StatePill state={event.state} />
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
  const [query, setQuery] = useState("");
  const [internalId, setInternalId] = useState(events[0]?.id);
  const [openFight, setOpenFight] = useState<Fight | null>(null);

  const selectedId = controlledId ?? internalId;
  const selectId = (id: string) => {
    setInternalId(id);
    onSelectId?.(id);
  };

  // Clear the search filter whenever selection changes so the picked event is
  // always visible (e.g. when chosen from the calendar).
  useEffect(() => {
    setQuery("");
  }, [selectedId]);

  const filtered = searchable
    ? events.filter((e) => matchesQuery(e, query))
    : events;
  const selected =
    filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? events[0];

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

  return (
    <div className="grid gap-5 xl:grid-cols-[260px_1fr]">
      {/* Event rail */}
      <div className="card-surface flex max-h-[420px] flex-col p-2 xl:max-h-[560px]">
        {searchable && (
          <div className="relative mb-2 shrink-0 px-1">
            <svg
              viewBox="0 0 24 24"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30"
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
              placeholder="Search fighter or event…"
              className="w-full rounded-lg border border-white/10 bg-ink-900/60 py-2 pl-9 pr-3 text-sm text-white/90 outline-none placeholder:text-white/30 focus:border-blood/50"
            />
          </div>
        )}
        <div className="flex flex-col gap-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-white/35">
              No matches for “{query}”.
            </p>
          ) : (
            filtered.map((e) => (
              <EventRailItem
                key={e.id}
                event={e}
                active={e.id === selected?.id}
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
            className="p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/5 pb-5">
              <div>
                <h3 className="font-display text-2xl uppercase leading-none sm:text-3xl">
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
              <span className="rounded-full border border-white/10 px-3 py-1 text-[11px] font-semibold text-white/55">
                {selected.fights.length} bouts
              </span>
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

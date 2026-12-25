import { useEffect, useMemo, useRef, useState } from "react";
import type { Fight, MmaEvent } from "@/types";
import { formatTime } from "@/lib/format";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function mainFight(event: MmaEvent): Fight {
  return event.fights.find((f) => f.isMain) ?? event.fights[0];
}

export function Calendar({
  events,
  onPick,
}: {
  events: MmaEvent[];
  onPick: (event: MmaEvent) => void;
}) {
  const byDay = useMemo(() => {
    const map = new Map<string, MmaEvent[]>();
    for (const e of events) {
      const k = dayKey(new Date(e.date));
      const list = map.get(k);
      if (list) list.push(e);
      else map.set(k, [e]);
    }
    return map;
  }, [events]);

  const initial = useMemo(() => {
    const now = Date.now();
    const next =
      events.find((e) => Date.parse(e.date) >= now) ?? events[events.length - 1];
    return next ? new Date(next.date) : new Date();
  }, [events]);

  const initialKey = dayKey(initial);
  const touched = useRef(false);

  const [cursor, setCursor] = useState(
    () => new Date(initial.getFullYear(), initial.getMonth(), 1)
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(initialKey);

  // Follow live refreshes to the newly discovered next event until the user
  // manually browses another month or day.
  useEffect(() => {
    if (touched.current) return;
    setCursor(new Date(initial.getFullYear(), initial.getMonth(), 1));
    setSelectedKey(initialKey);
  }, [initialKey, initial]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const shift = (delta: number) => {
    touched.current = true;
    setCursor(new Date(year, month + delta, 1));
  };

  const pickDay = (key: string) => {
    touched.current = true;
    setSelectedKey(key);
  };

  const selectedEvents = selectedKey ? byDay.get(selectedKey) ?? [] : [];
  const todayKey = dayKey(new Date());

  return (
    <div className="card-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-lg font-bold uppercase tracking-wide">
          {MONTHS[month]} <span className="text-white/40">{year}</span>
        </h3>
        <div className="flex gap-1">
          <button
            onClick={() => shift(-1)}
            aria-label="Previous month"
            className="grid h-7 w-7 place-items-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Chevron dir="left" />
          </button>
          <button
            onClick={() => shift(1)}
            aria-label="Next month"
            className="grid h-7 w-7 place-items-center rounded-md border border-white/10 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Chevron dir="right" />
          </button>
        </div>
      </div>

      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-white/25">
        {WEEKDAYS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <span key={i} />;
          const key = `${year}-${month}-${d}`;
          const dayEvents = byDay.get(key) ?? [];
          const has = dayEvents.length > 0;
          const isSelected = key === selectedKey;
          const isToday = key === todayKey;
          return (
            <button
              key={i}
              disabled={!has}
              onClick={() => pickDay(key)}
              className={`relative grid aspect-square place-items-center rounded-md text-xs transition-colors ${
                isSelected && has
                  ? "bg-blood font-semibold text-white shadow-glow"
                  : has
                    ? "bg-blood/15 font-medium text-white hover:bg-blood/30"
                    : "text-white/20"
              } ${isToday && !isSelected ? "ring-1 ring-inset ring-white/30" : ""}`}
            >
              {d}
              {dayEvents.length > 1 && (
                <span className="absolute right-0.5 top-0 text-[8px] font-bold text-gold">
                  {dayEvents.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected day events */}
      <div className="mt-4 border-t border-white/5 pt-3">
        {selectedEvents.length === 0 ? (
          <p className="py-2 text-center text-[11px] text-white/30">
            Highlighted days have fights — tap one.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {selectedEvents.map((e) => {
              const m = mainFight(e);
              return (
                <button
                  key={e.id}
                  onClick={() => onPick(e)}
                  title={`Open full card · ${e.fights.length} bouts`}
                  className="group rounded-lg border border-white/5 bg-white/[0.02] p-2.5 text-left transition-colors hover:border-blood/40 hover:bg-white/[0.05]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-white/90">
                      {e.shortName}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-white/35">
                      {formatTime(e.date)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-white/40">
                    {m.fighters[0].name} vs {m.fighters[1].name} · {e.fights.length} bouts
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
      <path
        d={dir === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

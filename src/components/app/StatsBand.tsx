import { useEffect, useRef, useState } from "react";
import { useInView } from "framer-motion";
import type { MmaEvent } from "@/types";
import { hasStarted } from "./useEvents";

function useCountUp(target: number, run: boolean, ms = 1100): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / ms, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return value;
}

function Stat({ value, label, run }: { value: number; label: string; run: boolean }) {
  const n = useCountUp(value, run);
  return (
    <div className="text-center">
      <div className="font-display text-4xl font-bold tabular-nums text-white sm:text-5xl">{n}</div>
      <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
        {label}
      </div>
    </div>
  );
}

export function StatsBand({ events }: { events: MmaEvent[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });

  const now = Date.now();
  const upcoming = events.filter((e) => !hasStarted(e, now)).length;
  const fights = events.reduce((sum, e) => sum + e.fights.length, 0);
  const fighters = new Set(
    events.flatMap((e) => e.fights.flatMap((f) => f.fighters.map((x) => x.name)))
  ).size;

  const stats = [
    { value: events.length, label: "Events" },
    { value: upcoming, label: "Upcoming" },
    { value: fights, label: "Bouts" },
    { value: fighters, label: "Fighters" },
  ];

  return (
    <div
      ref={ref}
      className="card-surface grid grid-cols-2 gap-6 px-6 py-8 sm:grid-cols-4"
    >
      {stats.map((s) => (
        <Stat key={s.label} value={s.value} label={s.label} run={inView} />
      ))}
    </div>
  );
}

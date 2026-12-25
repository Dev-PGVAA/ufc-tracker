import type { MmaEvent } from "@/types";

const PLACEHOLDER_RE = /^(?:tba|tbd)$/i;

export function Marquee({ events }: { events: MmaEvent[] }) {
  const names = Array.from(
    new Set(
      events
        .flatMap((e) => e.fights.filter((f) => f.isMain))
        .flatMap((f) => f.fighters.map((x) => x.name))
        .filter((name) => name && !PLACEHOLDER_RE.test(name.trim()))
    )
  ).slice(0, 16);

  if (names.length === 0) return null;

  // Repeat short lists so each half-track fills wide viewports without a gap.
  const tile: string[] = [];
  while (tile.length < 8) tile.push(...names);
  const loop = [...tile, ...tile];

  return (
    <div className="relative overflow-hidden border-y border-white/5 py-5 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
      <div className="flex w-max animate-marquee gap-8 whitespace-nowrap">
        {loop.map((name, i) => (
          <span key={i} className="flex items-center gap-8">
            <span className="font-display text-xl uppercase tracking-wide text-white/25 transition-colors hover:text-white/70">
              {name}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-blood/60" />
          </span>
        ))}
      </div>
    </div>
  );
}

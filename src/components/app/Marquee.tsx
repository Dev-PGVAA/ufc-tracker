import type { MmaEvent } from "@/types";

export function Marquee({ events }: { events: MmaEvent[] }) {
  const names = Array.from(
    new Set(
      events
        .flatMap((e) => e.fights.filter((f) => f.isMain))
        .flatMap((f) => f.fighters.map((x) => x.name))
    )
  ).slice(0, 16);

  if (names.length === 0) return null;
  const loop = [...names, ...names];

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

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import type { FightState } from "@/types";
import { initials } from "@/lib/format";

/** Country flag image with graceful initials fallback. */
export function Flag({ src, name }: { src?: string; name: string }) {
  if (!src) {
    return (
      <span className="grid h-5 w-7 place-items-center rounded-[3px] bg-white/10 text-[9px] font-bold text-white/60">
        {initials(name)}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="h-5 w-7 rounded-[3px] object-cover ring-1 ring-white/10"
    />
  );
}

/**
 * Divisional rank chip. The champion ("C" in the feed) gets a gold crown
 * badge; numbered contenders get a subtle bordered chip.
 */
export function RankBadge({ rank }: { rank?: string }) {
  if (!rank) return null;
  if (rank.toUpperCase() === "C") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-gold/50 bg-gradient-to-r from-gold/25 via-gold/10 to-gold/25 px-2 py-px text-[9px] font-bold uppercase tracking-wider text-gold shadow-glow-gold">
        <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="currentColor" aria-hidden>
          <path d="M3 17 2 7l5.5 4L12 4l4.5 7L22 7l-1 10H3Zm0 2h18v2H3v-2Z" />
        </svg>
        Champion
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-1.5 py-px text-[9px] font-bold tracking-wide text-white/65">
      {rank}
    </span>
  );
}

export function WeightTag({ value }: { value: string }) {
  return (
    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/55">
      {value}
    </span>
  );
}

export function StatePill({ state }: { state: FightState }) {
  if (state === "in") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-blood/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blood-bright">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blood opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-blood" />
        </span>
        Live
      </span>
    );
  }
  if (state === "post") {
    return (
      <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/45">
        Final
      </span>
    );
  }
  return (
    <span className="rounded-full bg-gold/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
      Upcoming
    </span>
  );
}

/** Fade + rise on scroll into view. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  desc,
}: {
  eyebrow: string;
  title: ReactNode;
  desc?: string;
}) {
  return (
    <div className="mb-10">
      <Reveal>
        <span className="eyebrow">
          <span className="h-px w-6 bg-blood" />
          {eyebrow}
        </span>
      </Reveal>
      <Reveal delay={0.05}>
        <h2 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none tracking-wide sm:text-5xl">
          {title}
        </h2>
      </Reveal>
      {desc && (
        <Reveal delay={0.1}>
          <p className="mt-3 max-w-xl text-sm text-white/45">{desc}</p>
        </Reveal>
      )}
    </div>
  );
}

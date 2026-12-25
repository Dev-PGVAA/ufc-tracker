import { motion } from "framer-motion";
import type { MmaEvent } from "@/types";
import { formatFullDate, formatTime } from "@/lib/format";
import { downloadEventIcs } from "@/lib/ics";
import { Countdown } from "./Countdown";
import { Photo } from "./Photo";
import { RankBadge } from "./ui";

function Corner({
  event,
  side,
}: {
  event: MmaEvent;
  side: "red" | "blue";
}) {
  const main = event.fights.find((f) => f.isMain) ?? event.fights[0];
  const fighter = side === "red" ? main.fighters[0] : main.fighters[1];
  const fromX = side === "red" ? -60 : 60;
  const accent = side === "red" ? "text-blood" : "text-sky-400";
  const finished = main.state === "post";
  const hasWinner = main.fighters[0].winner || main.fighters[1].winner;
  const won = finished && fighter.winner;
  const lost = finished && hasWinner && !fighter.winner;

  return (
    <motion.div
      initial={{ opacity: 0, x: fromX }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
      className={`flex min-w-0 flex-col items-center gap-3 text-center sm:gap-4 ${
        side === "red" ? "sm:flex-row sm:text-left" : "sm:flex-row-reverse sm:text-right"
      }`}
    >
      <Photo
        fighter={fighter}
        corner={side}
        size="lg"
        dim={lost}
        glow={won}
      />
      <div className="min-w-0">
        <span className={`text-[11px] font-bold uppercase tracking-[0.3em] ${accent}`}>
          {side} corner
        </span>
        <h3 className="mt-1 break-words font-display text-2xl font-bold uppercase leading-tight tracking-wide sm:text-3xl lg:text-4xl">
          {fighter.name}
        </h3>
        <div
          className={`mt-2 flex items-center justify-center gap-2 ${side === "blue" ? "sm:flex-row-reverse sm:justify-start" : "sm:justify-start"}`}
        >
          <RankBadge rank={fighter.rank} />
          {fighter.record && (
            <span className="text-xs font-medium text-white/45">{fighter.record}</span>
          )}
          {won && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-400">
              Def.
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function Hero({
  event,
  compactTop = false,
  upcoming = true,
  onViewCard,
}: {
  event: MmaEvent;
  compactTop?: boolean;
  upcoming?: boolean;
  onViewCard?: () => void;
}) {
  const main = event.fights.find((f) => f.isMain) ?? event.fights[0];
  const place = [event.venue?.city, event.venue?.country]
    .filter(Boolean)
    .join(", ");

  return (
    <section
      id="next"
      className={`relative scroll-mt-32 overflow-x-clip ${
        compactTop ? "pt-10 sm:pt-12" : "pt-32 sm:pt-40"
      }`}
    >
      <div className="container-wide">
        {/* Rotating octagon cage backdrop — centered, counter-rotating rings */}
        <div className="pointer-events-none absolute left-1/2 top-[42%] -z-10 h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2">
          <motion.svg
            aria-hidden
            viewBox="0 0 200 200"
            className="absolute inset-0 h-full w-full opacity-[0.12]"
            animate={{ rotate: 360 }}
            transition={{ duration: 120, repeat: Infinity, ease: "linear" }}
          >
            <polygon
              points="60,8 140,8 192,60 192,140 140,192 60,192 8,140 8,60"
              fill="none"
              stroke="url(#hg)"
              strokeWidth="0.5"
            />
            <defs>
              <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" style={{ stopColor: "rgb(var(--c-primary))" }} />
                <stop offset="1" style={{ stopColor: "rgb(var(--c-secondary))" }} />
              </linearGradient>
            </defs>
          </motion.svg>
          <motion.svg
            aria-hidden
            viewBox="0 0 200 200"
            className="absolute inset-[12%] h-[76%] w-[76%] opacity-[0.10]"
            animate={{ rotate: -360 }}
            transition={{ duration: 90, repeat: Infinity, ease: "linear" }}
          >
            <polygon
              points="70,28 130,28 172,70 172,130 130,172 70,172 28,130 28,70"
              fill="none"
              className="text-blood"
              stroke="currentColor"
              strokeWidth="0.5"
            />
          </motion.svg>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col items-center text-center"
        >
          <span className="eyebrow">
            <span className="relative flex h-2 w-2">
              {upcoming && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blood opacity-75" />}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-blood" />
            </span>
            {upcoming ? "Next Event" : "Latest Results"}
          </span>
          <h1 className="mt-4 max-w-4xl font-display text-4xl font-extrabold uppercase leading-[1.02] tracking-wide sm:text-6xl lg:text-7xl">
            {event.name}
          </h1>
          <p className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-white/50">
            <span>{formatFullDate(event.date)}</span>
            <span className="h-1 w-1 rounded-full bg-white/20" />
            <span>{formatTime(event.date)}</span>
            {place && (
              <>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{place}</span>
              </>
            )}
            {event.broadcast && (
              <>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span className="text-gold">{event.broadcast}</span>
              </>
            )}
          </p>
        </motion.div>

        {/* Headline bout */}
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
          <Corner event={event} side="red" />
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.45, type: "spring", stiffness: 220, damping: 14 }}
            className="relative grid h-12 w-12 place-items-center sm:h-20 sm:w-20"
          >
            <span className="absolute inset-0 animate-pulse-ring rounded-full border border-blood/40" />
            <span className="font-display text-2xl font-extrabold italic tracking-wider text-white sm:text-3xl">
              VS
            </span>
          </motion.div>
          <Corner event={event} side="blue" />
        </div>

        <div className="mt-3 flex items-center justify-center">
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/55">
            {main.weightClass} · {main.rounds} rounds
          </span>
        </div>

        {/* Countdown + CTAs */}
        <div className="mt-12 flex flex-col items-center gap-8">
          {upcoming && <Countdown iso={event.date} />}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={upcoming ? "#schedule" : "#results"}
              onClick={
                onViewCard
                  ? (e) => {
                      e.preventDefault();
                      onViewCard();
                    }
                  : undefined
              }
              className="rounded-full bg-blood px-6 py-3 text-sm font-semibold text-white shadow-glow transition-transform hover:scale-105"
            >
              {upcoming ? "View full card" : "View results"}
            </a>
            {upcoming && (
              <>
                <a
                  href="#results"
                  className="rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-white/80 transition-colors hover:bg-white/5"
                >
                  Latest results
                </a>
                <button
                  onClick={() => downloadEventIcs(event)}
                  title="Download .ics for your calendar"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-white/80 transition-colors hover:bg-white/5"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="5" width="18" height="16" rx="2" />
                    <path d="M8 3v4M16 3v4M3 10h18M12 13v5M9.5 15.5h5" strokeLinecap="round" />
                  </svg>
                  Add to calendar
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

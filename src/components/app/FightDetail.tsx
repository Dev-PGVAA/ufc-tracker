import { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import type { Fight, Fighter, MmaEvent } from "@/types";
import { toggleFavorite } from "@/lib/favorites";
import { formatFullDate, formatTime, parseRecord, relativeTime } from "@/lib/format";
import { useFavorites } from "./useFavorites";
import { Photo } from "./Photo";
import { RankBadge } from "./ui";

const UNANNOUNCED = new Set(["TBA", "TBD"]);

function resultLabel(fighter: Fighter, hasWinner: boolean, detail: string): string {
  if (hasWinner) return fighter.winner ? "Win" : "Loss";
  if (/no contest|could not continue|\bnc\b/i.test(detail)) return "NC";
  if (/\bdraw\b/i.test(detail)) return "Draw";
  return "—";
}

function TaleRow({
  a,
  label,
  b,
  highlight,
}: {
  a: string;
  label: string;
  b: string;
  highlight?: "a" | "b";
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5">
      <span
        className={`text-right text-sm font-semibold ${
          highlight === "a" ? "text-emerald-400" : "text-white/85"
        }`}
      >
        {a || "—"}
      </span>
      <span className="text-[10px] font-semibold uppercase tracking-widest text-white/35">
        {label}
      </span>
      <span
        className={`text-left text-sm font-semibold ${
          highlight === "b" ? "text-emerald-400" : "text-white/85"
        }`}
      >
        {b || "—"}
      </span>
    </div>
  );
}

function FollowButton({ name }: { name: string }) {
  const following = useFavorites().has(name);
  if (UNANNOUNCED.has(name.toUpperCase())) return null;
  return (
    <button
      onClick={() => toggleFavorite(name)}
      aria-pressed={following}
      className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
        following
          ? "border-gold/40 bg-gold/15 text-gold"
          : "border-white/10 text-white/40 hover:border-gold/30 hover:text-gold"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill={following ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
        <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21l1.2-6.9-5-4.9 6.9-1z" strokeLinejoin="round" />
      </svg>
      {following ? "Following" : "Follow"}
    </button>
  );
}

function Corner({
  fighter,
  corner,
  state,
  hasWinner,
}: {
  fighter: Fighter;
  corner: "red" | "blue";
  state: Fight["state"];
  hasWinner: boolean;
}) {
  const won = state === "post" && fighter.winner;
  const lost = state === "post" && hasWinner && !fighter.winner;
  const accent = corner === "red" ? "text-blood" : "text-sky-400";
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      <Photo fighter={fighter} corner={corner} size="xl" dim={lost} glow={won} />
      <span className={`mt-3 text-[10px] font-bold uppercase tracking-[0.25em] ${accent}`}>
        {corner} corner
      </span>
      <h3
        className={`mt-1 font-display text-xl font-bold uppercase leading-tight tracking-wide sm:text-2xl ${
          lost ? "text-white/50" : "text-white"
        }`}
      >
        {fighter.name}
      </h3>
      <div className="mt-1.5 flex items-center justify-center gap-1.5">
        <RankBadge rank={fighter.rank} />
        {fighter.record && (
          <span className="text-xs text-white/45">{fighter.record}</span>
        )}
        {!fighter.rank && !fighter.record && (
          <span className="text-xs text-white/45">—</span>
        )}
      </div>
      <FollowButton name={fighter.name} />
      {won && (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-gradient-to-r from-emerald-500/25 to-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 shadow-[0_0_18px_-4px_rgba(52,211,153,0.5)]">
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
            <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Winner
        </span>
      )}
    </div>
  );
}

function WinBar({
  fighter,
  corner,
}: {
  fighter: Fighter;
  corner: "red" | "blue";
}) {
  const stats = parseRecord(fighter.record);
  const pct = stats?.winPct ?? 0;
  const fill = corner === "red" ? "bg-blood" : "bg-sky-400";
  const text = corner === "red" ? "text-blood-bright" : "text-sky-400";
  return (
    <div className={corner === "blue" ? "text-right" : ""}>
      <div
        className={`flex items-baseline gap-1.5 ${
          corner === "blue" ? "flex-row-reverse" : ""
        }`}
      >
        <span className={`font-display text-2xl font-bold tabular-nums ${text}`}>
          {stats ? `${pct}%` : "—"}
        </span>
        <span className="text-[11px] text-white/40">
          {stats ? `${stats.wins}-${stats.losses}-${stats.draws}` : "no record"}
        </span>
      </div>
      <div
        className={`mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06] ${
          corner === "blue" ? "rotate-180" : ""
        }`}
      >
        <motion.div
          className={`h-full rounded-full ${fill}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
        />
      </div>
    </div>
  );
}

function WinRate({ a, b }: { a: Fighter; b: Fighter }) {
  // Only meaningful when at least one career record is known.
  if (!parseRecord(a.record) && !parseRecord(b.record)) return null;
  return (
    <section>
      <h4 className="mb-2 text-center text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">
        Win Rate
      </h4>
      <div className="grid grid-cols-2 gap-5 rounded-xl border border-white/5 bg-white/[0.02] p-4">
        <WinBar fighter={a} corner="red" />
        <WinBar fighter={b} corner="blue" />
      </div>
    </section>
  );
}

export function FightDetail({
  fight,
  event,
  onClose,
}: {
  fight: Fight;
  event: MmaEvent;
  onClose: () => void;
}) {
  const [a, b] = fight.fighters;
  const finished = fight.state === "post";
  const live = fight.state === "in";
  const hasWinner = a.winner || b.winner;

  // Esc to close + lock background scroll while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const place = [event.venue?.name, event.venue?.city, event.venue?.country]
    .filter(Boolean)
    .join(" · ");

  const hasOdds = Boolean(a.odds || b.odds);

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[60] grid grid-cols-1 place-items-end bg-black/70 p-3 backdrop-blur-md sm:place-items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`${a.name} vs ${b.name}`}
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 30, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="card-surface relative max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto shadow-card sm:max-h-[calc(100dvh-3rem)]"
      >
        {/* glow header band */}
        <div className="relative border-b border-white/5 bg-gradient-to-b from-blood/[0.12] to-transparent px-5 pb-6 pt-5 sm:px-7">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                {fight.weightClass}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-white/35">
                {fight.rounds} rounds
              </span>
              {fight.isMain && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-gradient-to-r from-blood-deep via-blood to-blood-bright px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-glow">
                  <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="currentColor" aria-hidden>
                    <path d="M12 2 9.1 8.6 2 9.2l5.5 4.8L5.8 21 12 17.3 18.2 21l-1.7-7 5.5-4.8-7.1-.6L12 2Z" />
                  </svg>
                  Main Event
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* matchup */}
          <div className="mt-6 flex items-start gap-3">
            <Corner fighter={a} corner="red" state={fight.state} hasWinner={hasWinner} />
            <div className="flex flex-col items-center pt-6">
              <span className="font-display text-3xl font-extrabold italic tracking-wider text-white/70">VS</span>
              {finished ? (
                <span className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-white/35">
                  {fight.detail || "Final"}
                </span>
              ) : live ? (
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-blood/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blood-bright">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blood opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-blood" />
                  </span>
                  Live
                </span>
              ) : (
                <div className="mt-1.5 flex flex-col items-center">
                  <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                    {relativeTime(fight.date)}
                  </span>
                  <span className="mt-1 whitespace-nowrap text-[10px] tabular-nums text-white/40">
                    {formatTime(fight.date)} your time
                  </span>
                </div>
              )}
            </div>
            <Corner fighter={b} corner="blue" state={fight.state} hasWinner={hasWinner} />
          </div>
        </div>

        {/* body */}
        <div className="grid gap-5 px-5 py-6 sm:px-7">
          {/* Tale of the tape */}
          <section>
            <h4 className="mb-1 text-center text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">
              Tale of the Tape
            </h4>
            <div className="divide-y divide-white/[0.04] rounded-xl border border-white/5 bg-white/[0.02] px-4">
              {(a.rank || b.rank) && (
                <TaleRow
                  a={a.rank?.toUpperCase() === "C" ? "Champion" : a.rank ?? ""}
                  label="Rank"
                  b={b.rank?.toUpperCase() === "C" ? "Champion" : b.rank ?? ""}
                />
              )}
              {(a.record || b.record) && (
                <TaleRow a={a.record ?? ""} label="Record" b={b.record ?? ""} />
              )}
              {(a.country || b.country) && (
                <TaleRow a={a.country ?? ""} label="Country" b={b.country ?? ""} />
              )}
              <TaleRow
                a={finished ? resultLabel(a, hasWinner, fight.detail) : "—"}
                label="Result"
                b={finished ? resultLabel(b, hasWinner, fight.detail) : "—"}
                highlight={
                  finished && hasWinner ? (a.winner ? "a" : "b") : undefined
                }
              />
            </div>
          </section>

          {/* Win rate (computed from career records) */}
          <WinRate a={a} b={b} />

          {/* Betting odds — parsed off the event page when listed */}
          {hasOdds && (
            <section>
              <h4 className="mb-2 text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">
                Betting Odds
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-center">
                  <p className="truncate text-xs text-white/50">{a.shortName}</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-blood-bright">
                    {a.odds ?? "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-center">
                  <p className="truncate text-xs text-white/50">{b.shortName}</p>
                  <p className="mt-1 font-display text-2xl font-bold tabular-nums text-sky-400">
                    {b.odds ?? "—"}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Event info */}
          <section className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">
              Event
            </h4>
            <p className="mt-2 font-display text-xl font-bold uppercase leading-tight tracking-wide">
              {event.name}
            </p>
            <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2 text-white/55">
                <Dot /> {formatFullDate(event.date)} · {formatTime(event.date)}
              </div>
              {place && (
                <div className="flex items-center gap-2 text-white/55">
                  <Dot /> {place}
                </div>
              )}
              {event.broadcast && (
                <div className="flex items-center gap-2 text-white/55">
                  <Dot /> <span className="text-gold">{event.broadcast}</span>
                </div>
              )}
            </dl>
          </section>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

function Dot() {
  return <span className="h-1 w-1 shrink-0 rounded-full bg-blood" />;
}

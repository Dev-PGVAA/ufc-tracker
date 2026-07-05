import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Fight, Fighter, MmaEvent } from "@/types";
import { fetchOdds, type FightOdds } from "@/lib/espn";
import { formatFullDate, formatTime, parseRecord, relativeTime } from "@/lib/format";
import { Photo } from "./Photo";

function useOdds(eventId: string, compId: string) {
  const [odds, setOdds] = useState<FightOdds | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchOdds(eventId, compId)
      .then((o) => !cancelled && setOdds(o))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [eventId, compId]);
  return { odds, loading };
}

function fmtMoneyline(v?: number): string | null {
  if (typeof v !== "number") return null;
  return v > 0 ? `+${v}` : `${v}`;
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

function Corner({
  fighter,
  corner,
  state,
}: {
  fighter: Fighter;
  corner: "red" | "blue";
  state: Fight["state"];
}) {
  const won = state === "post" && fighter.winner;
  const lost = state === "post" && !fighter.winner;
  const accent = corner === "red" ? "text-blood" : "text-sky-400";
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      <Photo fighter={fighter} corner={corner} size="xl" dim={lost} glow={won} />
      <span className={`mt-3 text-[10px] font-bold uppercase tracking-[0.25em] ${accent}`}>
        {corner} corner
      </span>
      <h3
        className={`mt-1 font-display text-xl uppercase leading-none sm:text-2xl ${
          lost ? "text-white/50" : "text-white"
        }`}
      >
        {fighter.name}
      </h3>
      <p className="mt-1 text-xs text-white/45">{fighter.record ?? "—"}</p>
      {won && (
        <span className="mt-2 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-400">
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
        <span className={`font-display text-2xl ${text}`}>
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
  const { odds, loading: oddsLoading } = useOdds(event.id, fight.id);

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

  const mlA = fmtMoneyline(odds?.moneylineA);
  const mlB = fmtMoneyline(odds?.moneylineB);
  const hasOdds = Boolean(odds && (odds.details || mlA || mlB));

  return (
    <motion.div
      className="fixed inset-0 z-[60] grid place-items-end overflow-y-auto bg-black/70 p-3 backdrop-blur-md sm:place-items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 30, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="card-surface relative w-full max-w-2xl overflow-hidden shadow-card"
      >
        {/* glow header band */}
        <div className="relative border-b border-white/5 bg-gradient-to-b from-blood/[0.12] to-transparent px-5 pb-6 pt-5 sm:px-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                {fight.weightClass}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-white/35">
                {fight.rounds} rounds
              </span>
              {fight.isMain && (
                <span className="rounded-full bg-blood px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                  Main Event
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* matchup */}
          <div className="mt-6 flex items-start gap-3">
            <Corner fighter={a} corner="red" state={fight.state} />
            <div className="flex flex-col items-center pt-6">
              <span className="font-display text-3xl italic text-white/70">VS</span>
              {finished ? (
                <span className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-white/35">
                  {fight.detail || "Final"}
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
            <Corner fighter={b} corner="blue" state={fight.state} />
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
              <TaleRow
                a={a.record ?? ""}
                label="Record"
                b={b.record ?? ""}
              />
              <TaleRow a={a.country ?? ""} label="Country" b={b.country ?? ""} />
              <TaleRow
                a={finished ? (a.winner ? "Win" : "Loss") : "—"}
                label="Result"
                b={finished ? (b.winner ? "Win" : "Loss") : "—"}
                highlight={finished ? (a.winner ? "a" : "b") : undefined}
              />
            </div>
          </section>

          {/* Win rate (computed from career records) */}
          <WinRate a={a} b={b} />

          {/* Betting odds — only when the feed actually has them */}
          {(hasOdds || oddsLoading) && (
            <section>
              <h4 className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">
                <span>Betting Odds</span>
                {odds?.provider && (
                  <span className="font-medium normal-case tracking-normal text-white/30">
                    {odds.provider}
                  </span>
                )}
              </h4>
              {hasOdds ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-center">
                    <p className="truncate text-xs text-white/50">{a.shortName}</p>
                    <p className="mt-1 font-display text-2xl text-blood-bright">
                      {mlA ?? "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-center">
                    <p className="truncate text-xs text-white/50">{b.shortName}</p>
                    <p className="mt-1 font-display text-2xl text-sky-400">
                      {mlB ?? "—"}
                    </p>
                  </div>
                  {odds?.details && (
                    <p className="col-span-2 text-center text-xs text-white/40">
                      {odds.details}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.01] px-4 py-3 text-center text-xs text-white/35">
                  Checking the books…
                </div>
              )}
            </section>
          )}

          {/* Event info */}
          <section className="rounded-xl border border-white/5 bg-white/[0.02] p-4">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/40">
              Event
            </h4>
            <p className="mt-2 font-display text-lg uppercase leading-tight">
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
    </motion.div>
  );
}

function Dot() {
  return <span className="h-1 w-1 shrink-0 rounded-full bg-blood" />;
}

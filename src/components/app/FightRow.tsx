import { motion } from "framer-motion";
import type { Fight, Fighter } from "@/types";
import { formatTime } from "@/lib/format";
import { Photo } from "./Photo";

function FighterCell({
  fighter,
  corner,
  align,
  state,
}: {
  fighter: Fighter;
  corner: "red" | "blue";
  align: "left" | "right";
  state: Fight["state"];
}) {
  const showResult = state === "post";
  const won = showResult && fighter.winner;
  const lost = showResult && !fighter.winner;
  return (
    <div
      className={`flex min-w-0 items-center gap-3 ${
        align === "right" ? "flex-row-reverse text-right" : "text-left"
      }`}
    >
      <Photo fighter={fighter} corner={corner} size="md" dim={lost} glow={won} />
      <div className="min-w-0">
        <div
          className={`flex items-center gap-1.5 ${
            align === "right" ? "flex-row-reverse" : ""
          }`}
        >
          <p
            className={`truncate text-sm font-semibold leading-tight sm:text-[15px] ${
              won ? "text-white" : lost ? "text-white/45" : "text-white/90"
            }`}
          >
            {fighter.name}
          </p>
          {won && (
            <span className="rounded bg-emerald-500/20 px-1 py-px text-[9px] font-bold uppercase text-emerald-400">
              W
            </span>
          )}
        </div>
        {fighter.record && (
          <p className="mt-0.5 text-[11px] tabular-nums text-white/35">
            {fighter.record}
          </p>
        )}
      </div>
    </div>
  );
}

function Center({ fight }: { fight: Fight }) {
  const finished = fight.state === "post";
  const live = fight.state === "in";
  return (
    <div className="flex w-16 shrink-0 flex-col items-center gap-1 sm:w-36">
      <span className="hidden whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white/55 sm:block">
        {fight.weightClass}
      </span>
      <span
        className={`font-display text-sm italic leading-none ${
          live ? "text-blood-bright" : finished ? "text-white/30" : "text-white/70"
        }`}
      >
        {live ? "LIVE" : finished ? "FINAL" : "VS"}
      </span>
      {!finished && !live && fight.date ? (
        <span className="whitespace-nowrap text-[10px] font-semibold tabular-nums text-gold sm:text-[11px]">
          {formatTime(fight.date)}
        </span>
      ) : (
        <span className="hidden text-[9px] font-medium uppercase tracking-wider text-white/30 sm:block">
          {fight.rounds} rds
        </span>
      )}
    </div>
  );
}

export function FightRow({
  fight,
  index,
  onSelect,
}: {
  fight: Fight;
  index: number;
  onSelect: (fight: Fight) => void;
}) {
  const [a, b] = fight.fighters;

  return (
    <motion.button
      type="button"
      onClick={() => onSelect(fight)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.04, ease: "easeOut" }}
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      className={`group relative grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border px-3 py-3 text-left transition-colors sm:gap-4 sm:px-5 ${
        fight.isMain
          ? "border-blood/30 bg-gradient-to-r from-blood/[0.10] via-transparent to-blood/[0.10] hover:border-blood/50"
          : "border-white/5 bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.05]"
      }`}
    >
      {fight.isMain && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-blood px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-glow">
          Main Event
        </span>
      )}
      <FighterCell fighter={a} corner="red" align="left" state={fight.state} />
      <Center fight={fight} />
      <FighterCell fighter={b} corner="blue" align="right" state={fight.state} />

      {/* hover overlay: dim the whole row, accent label on top */}
      <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-2xl bg-ink-950/70 opacity-0 backdrop-blur-[2px] transition-opacity duration-200 group-hover:opacity-100">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-blood-bright">
          View bout
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
    </motion.button>
  );
}

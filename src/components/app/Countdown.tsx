import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { countdownTo, pad, type Countdown as CountdownT } from "@/lib/format";

function Unit({ value, label }: { value: number; label: string }) {
  const text = pad(value);
  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-16 w-14 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-ink-800/80 sm:h-20 sm:w-[4.5rem]">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/40" />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={text}
            initial={{ y: "-100%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="font-display text-3xl font-bold tabular-nums text-white sm:text-4xl"
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">
        {label}
      </span>
    </div>
  );
}

export function Countdown({ iso }: { iso: string }) {
  const [c, setC] = useState<CountdownT>(() => countdownTo(iso));

  useEffect(() => {
    const initial = countdownTo(iso);
    setC(initial);
    if (initial.done) return;
    const id = setInterval(() => {
      const next = countdownTo(iso);
      setC(next);
      if (next.done) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [iso]);

  if (c.done) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-blood/40 bg-blood/10 px-4 py-3 font-display text-lg uppercase tracking-wide text-blood-bright">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blood opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-blood" />
        </span>
        Fight night is live
      </div>
    );
  }

  return (
    <div className="flex items-end gap-2 sm:gap-3">
      <Unit value={c.days} label="Days" />
      <span className="pb-7 font-display text-2xl text-white/20">:</span>
      <Unit value={c.hours} label="Hrs" />
      <span className="pb-7 font-display text-2xl text-white/20">:</span>
      <Unit value={c.minutes} label="Min" />
      <span className="pb-7 font-display text-2xl text-white/20">:</span>
      <Unit value={c.seconds} label="Sec" />
    </div>
  );
}

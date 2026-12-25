import { useEffect, useState } from "react";
import { LEAGUES, LEAGUE_ORDER, type LeagueId } from "@/lib/leagues";
import UfcApp from "./UfcApp";

const LEAGUE_STORAGE_KEY = "octagon:league";

function initialLeague(): LeagueId {
  // Guarded because the island is also rendered at build time (SSR), where
  // localStorage doesn't exist.
  try {
    const saved = localStorage.getItem(LEAGUE_STORAGE_KEY);
    if (saved && Object.hasOwn(LEAGUES, saved)) return saved as LeagueId;
  } catch {
    // Private browsing may deny storage access entirely.
  }
  return "ufc";
}

export default function AppShell() {
  const [active, setActive] = useState<LeagueId>(initialLeague);
  const league = LEAGUES[active];

  // Drive the global palette + the static nav/footer brand from the active
  // league, and remember the choice for the next visit.
  useEffect(() => {
    document.documentElement.dataset.theme = league.id;
    document.title = `Octagon·Live — ${league.label} Fight Tracker`;
    for (const el of document.querySelectorAll("[data-brand-label]")) {
      el.textContent = league.label;
    }
    try {
      localStorage.setItem(LEAGUE_STORAGE_KEY, league.id);
    } catch {
      // Storage blocked — the toggle still works, we just don't persist it.
    }
  }, [league]);

  return (
    <>
      <div className="fixed inset-x-0 top-[4.75rem] z-40 flex justify-center px-3">
        <div
          role="group"
          aria-label="Promotion"
          className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-white/10 bg-ink-900/90 sm:gap-1 p-1 backdrop-blur-xl shadow-card"
        >
          {LEAGUE_ORDER.map((id) => {
            const l = LEAGUES[id];
            const on = id === active;
            return (
              <button
                key={id}
                type="button"
                aria-label={l.name}
                aria-pressed={on}
                onClick={() => setActive(id)}
                className={
                  "shrink-0 rounded-full px-1.5 py-2 text-xs font-bold uppercase tracking-normal transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white sm:px-5 sm:text-sm sm:tracking-wide " +
                  (on
                    ? "bg-blood text-white shadow-glow"
                    : "text-white/50 hover:text-white hover:bg-white/5")
                }
              >
                {l.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Remount on league change so all internal state (selections, search,
          scroll anchors) resets cleanly between promotions. */}
      <UfcApp key={active} league={league} />
    </>
  );
}

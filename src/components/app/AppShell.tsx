import { useEffect, useState } from "react";
import { LEAGUES, LEAGUE_ORDER, type LeagueId } from "@/lib/leagues";
import UfcApp from "./UfcApp";

/**
 * Top-level island. Owns the active-league tab, swaps the CSS-variable palette
 * by stamping `data-theme` on <html>, and renders the shared board for the
 * selected league. Both leagues reuse the exact same UI — only the data source
 * and the accent palette change.
 */
const LEAGUE_STORAGE_KEY = "octagon:league";

function initialLeague(): LeagueId {
  // Guarded because the island is also rendered at build time (SSR), where
  // localStorage doesn't exist.
  try {
    const saved = localStorage.getItem(LEAGUE_STORAGE_KEY);
    if (saved && saved in LEAGUES) return saved as LeagueId;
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
    document.documentElement.dataset.theme = league.theme;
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
      <div className="fixed left-1/2 top-[4.75rem] z-40 -translate-x-1/2">
        <div
          role="tablist"
          aria-label="Promotion"
          className="flex items-center gap-1 rounded-full border border-white/10 bg-ink-900/70 p-1 backdrop-blur-xl shadow-card"
        >
          {LEAGUE_ORDER.map((id) => {
            const l = LEAGUES[id];
            const on = id === active;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={on}
                onClick={() => setActive(id)}
                className={
                  "rounded-full px-5 py-1.5 text-sm font-semibold uppercase tracking-wide transition-colors " +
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

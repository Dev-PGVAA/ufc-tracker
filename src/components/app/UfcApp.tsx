import { useEffect, useState } from "react";
import type { MmaEvent } from "@/types";
import type { League } from "@/lib/leagues";
import { useEvents, splitEvents, hasStarted, effectiveEventState, isCurrentlyLive } from "./useEvents";
import { Hero } from "./Hero";
import { StatsBand } from "./StatsBand";
import { Marquee } from "./Marquee";
import { EventBoard } from "./EventBoard";
import { Calendar } from "./Calendar";
import { Reveal, SectionHeader } from "./ui";

function Skeleton() {
  return (
    <div className="container-wide pt-40">
      <div className="flex flex-col items-center gap-6 text-center">
        <div className="h-3 w-24 animate-pulse rounded-full bg-white/10" />
        <div className="h-16 w-full max-w-2xl animate-pulse rounded-2xl bg-white/[0.06]" />
        <div className="h-4 w-80 animate-pulse rounded-full bg-white/10" />
        <div className="mt-6 flex gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 w-16 animate-pulse rounded-xl bg-white/[0.06]" />
          ))}
        </div>
      </div>
      <div className="mt-16 flex items-center justify-center gap-2 text-sm text-white/40">
        <span className="h-2 w-2 animate-ping rounded-full bg-blood" />
        Loading live fight data…
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="container-wide pt-40">
      <div className="card-surface mx-auto max-w-md px-8 py-12 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-blood/15 text-blood">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 className="mt-4 font-display text-xl uppercase">Couldn’t reach the data feed</h2>
        <p className="mt-2 text-sm text-white/45">{message}</p>
        <button
          onClick={onRetry}
          className="mt-6 rounded-full bg-blood px-6 py-2.5 text-sm font-semibold text-white shadow-glow transition-transform hover:scale-105"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

export default function UfcApp({ league }: { league: League }) {
  const { status, events, stale, refreshing, error, reload } = useEvents(league.load);
  const [scheduleSel, setScheduleSel] = useState<string>();
  const [resultsSel, setResultsSel] = useState<string>();

  // Calendar / Hero → board: select the event in the right board and scroll to
  // it so the full card (all bouts) is shown, not just the headline bout.
  const pickEvent = (event: MmaEvent) => {
    const isPast = hasStarted(event);
    if (isPast) setResultsSel(event.id);
    else setScheduleSel(event.id);
    requestAnimationFrame(() => {
      document
        .getElementById(isPast ? "results" : "schedule")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const { next, upcoming, past } = splitEvents(events);
  const featured = next ?? past.find((event) => effectiveEventState(event) === "post");

  // Drive the static nav "Live" button from real data: active + linked when a
  // card is actually in progress, disabled otherwise.
  useEffect(() => {
    const el = document.getElementById("live-link") as HTMLAnchorElement | null;
    if (!el) return;
    const label = el.querySelector("[data-live-label]");
    const liveEvent = events.find((e) => isCurrentlyLive(e));
    if (liveEvent) {
      el.dataset.live = "true";
      el.removeAttribute("aria-disabled");
      el.href = liveEvent.url || league.eventsUrl;
      el.title = `Watch ${liveEvent.shortName}`;
      if (label) label.textContent = "Live";
    } else {
      el.dataset.live = "false";
      el.setAttribute("aria-disabled", "true");
      el.removeAttribute("href");
      el.title = "No live event right now";
      if (label) label.textContent = "Offline";
    }
  }, [events, league]);

  useEffect(() => {
    const link = document.querySelector<HTMLElement>('[data-featured-link]');
    if (!link) return;
    link.textContent = next ? "Next Event" : "Latest Event";
    link.hidden = !featured;
  }, [next, featured]);

  if (status === "loading") return <Skeleton />;
  if (status === "error") {
    return <ErrorState message={error ?? "Unknown error"} onRetry={reload} />;
  }

  const showBanner = stale || refreshing;

  return (
    <>
      {showBanner && (
        <div className="container-wide pt-32 sm:pt-36">
          <div className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-2.5 text-center text-xs text-gold">
            {refreshing ? (
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-gold" />
                Refreshing live data…
              </span>
            ) : (
              <>
                Showing saved data — live updates may be unavailable.
                <button onClick={reload} className="ml-3 underline hover:text-white">
                  Refresh
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {featured ? (
        <Hero
          event={featured}
          upcoming={Boolean(next)}
          compactTop={showBanner}
          onViewCard={() => pickEvent(featured)}
        />
      ) : (
        <div
          className={`container-wide text-center text-white/50 ${
            showBanner ? "pt-12" : "pt-40"
          }`}
        >
          Check the schedule and results below.
        </div>
      )}

      <div className="container-wide mt-16">
        <Reveal>
          <StatsBand events={events} />
        </Reveal>
      </div>

      <div className="mt-16">
        <Marquee events={upcoming.length ? upcoming : events} />
      </div>

      <div className="container-wide pt-24">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* Left: schedule + results */}
          <div className="min-w-0 space-y-20">
            {upcoming.length > 0 && (
              <section id="schedule" className="scroll-mt-32">
                <SectionHeader
                  eyebrow="Schedule"
                  title={<>Upcoming <span className="text-stroke">Cards</span></>}
                  desc="Every announced card. Search by fighter or event, then pick one for the full fight order."
                />
                <Reveal delay={0.1}>
                  <EventBoard
                    events={upcoming}
                    emptyLabel="No upcoming cards announced."
                    searchable
                    selectedId={scheduleSel}
                    onSelectId={setScheduleSel}
                  />
                </Reveal>
              </section>
            )}

            <section id="results" className="scroll-mt-32">
              <SectionHeader
                eyebrow="Results"
                title={<>Fight <span className="text-stroke">Results</span></>}
                desc="Completed events with winners highlighted. Search the archive by fighter or event."
              />
              <Reveal delay={0.1}>
                <EventBoard
                  events={past}
                  emptyLabel="No completed events yet."
                  searchable
                  selectedId={resultsSel}
                  onSelectId={setResultsSel}
                />
              </Reveal>
            </section>

            {upcoming.length === 0 && (
              <section id="schedule" className="scroll-mt-32 rounded-2xl border border-white/10 px-5 py-5 sm:px-6">
                <h2 className="font-display text-xl font-bold uppercase">Upcoming cards</h2>
                <p className="mt-2 text-sm text-white/60">
                  {league.id === "pfl"
                    ? "PFL concluded its schedule in Lyon. Its MMA events move to the MVP brand in 2027."
                    : "No upcoming cards are listed yet."}
                </p>
                <a
                  href={league.id === "pfl"
                    ? "https://pflmma.com/news/pfl-lyon-full-card-confirmed-for-december-19-at-ldlc-arena/"
                    : league.eventsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block text-sm font-semibold text-gold underline-offset-4 hover:underline"
                >
                  {league.id === "pfl" ? "Read the PFL announcement" : "Check the official schedule"}
                </a>
              </section>
            )}
          </div>

          {/* Right: sticky compact calendar, top-aligned with the boards */}
          <aside
            id="calendar"
            className="order-first scroll-mt-32 lg:order-none lg:mt-[124px]"
          >
            <div className="lg:sticky lg:top-32">
              <h3 className="eyebrow mb-3">
                <span className="h-px w-6 bg-blood" />
                Fight Calendar
              </h3>
              <Reveal>
                <Calendar events={events} onPick={pickEvent} />
              </Reveal>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}

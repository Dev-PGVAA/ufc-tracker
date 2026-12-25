# Octagon·Live — UFC Fight Tracker

A landing-style, **fully client-side** UFC fight tracker. Live event cards,
results, countdowns and per-bout detail — no backend, no database, no API keys.

## Stack

- **Astro 7** (static output) — shell + landing sections
- **React islands** + **Framer Motion** — interactive, animated tracker
- **Tailwind CSS** — design system

## Data

No APIs at all — both leagues are **parsed straight from the promotions' own
sites** (server-rendered HTML), with the same two-layer model each:

| League | Source | Build-time snapshot | Live client loader |
|---|---|---|---|
| UFC | `ufc.com/events` + event pages | [scripts/scrape-ufc.mjs](scripts/scrape-ufc.mjs) → `public/ufc-events.json` | [src/lib/ufc.ts](src/lib/ufc.ts) via CORS proxy |
| RAF | `realamericanfreestyle.com` | [scripts/scrape-raf.mjs](scripts/scrape-raf.mjs) → `public/raf-events.json` | [src/lib/raf.ts](src/lib/raf.ts) via CORS proxy |

- The UFC parser ([src/lib/ufc-parse.mjs](src/lib/ufc-parse.mjs)) is **shared
  verbatim** between the Node build scraper and the browser loader — one source
  of truth for the selectors. It extracts fight cards, ranks, countries,
  photos, betting odds and (once finished) per-corner win/loss with
  method/round/time.
- Neither site sends CORS headers. Local development uses a same-origin,
  allowlisted `/__scrape` endpoint to fetch official pages directly. Static
  deployments try AllOrigins; `corsproxy.io` is no longer used because it
  requires an API key.
- Load order: merge the bundled snapshot with validated saved data, render it
  immediately, then refresh live when the cache expires or Refresh is clicked.
  A failed live request keeps the saved schedule visible. Empty scrapes fail
  without replacing snapshots, and refreshes preserve older archived events.
- Everything is normalized into clean types ([src/types.ts](src/types.ts));
  bump the loader cache-key version whenever the shape changes.

RAF parsing is shared between the browser and build, supports the current and
legacy official page templates, filters translated sitemap duplicates, and
converts full/abbreviated dates across regional timezones with daylight-saving
rules.

Snapshots refresh automatically on every `pnpm dev` and `pnpm build` (both run
`pnpm test` and scrape UFC + RAF in parallel), or manually via `pnpm scrape`,
`pnpm scrape:ufc`, or `pnpm scrape:raf`.
Static hosting should rebuild regularly: public proxy access is best-effort,
so a static deployment cannot guarantee live freshness by itself.

## Features

- Hero with the next event, headline bout and a live countdown.
- Animated **schedule** and **results** boards: event rail + full fight card,
  search by fighter or event.
- Click any bout → detail modal: photos, tale of the tape (rank, record,
  country), result/method, venue & location, betting odds (when listed).
- **Follow fighters** — star anyone in the bout modal; followed fighters are
  highlighted on cards, events featuring them get a star in the rail, and a
  one-tap filter shows only their cards (persisted in `localStorage`).
- **Add to calendar** — download any upcoming card as an `.ics` file (hero
  button + per-event button on the schedule board).
- League switcher (UFC / RAF) with per-league theming, shared UI.
- Responsive, reduced-motion aware, dark UFC-styled theme.

## Develop

```bash
pnpm install
pnpm dev       # runs tests + refreshes UFC/RAF snapshots + starts http://localhost:4321
pnpm dev:fast  # starts Astro dev server immediately without re-scraping
pnpm test      # data parsing, cache and fallback regression tests
pnpm build     # runs tests + refreshes snapshots + builds static site -> dist/
pnpm preview
```

> Demo project. Not affiliated with the UFC or RAF.

![Octagon·Live](assets/banner.png)

# Octagon·Live

A combat sports tracker for UFC, PFL, ONE Championship, OKTAGON MMA, BKFC and Real American Freestyle. Browse upcoming cards, check results, follow fighters and export events to your calendar. Dates and times appear in your local time zone.

Built with Astro, React, Tailwind CSS and Framer Motion. The production site is static. No account, database or API key is required.

![Saved fight card in offline mode](assets/screenshots/calendar.png)

## Quick start

Use Node.js 22.12+ and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:4321](http://localhost:4321). The dev command runs tests and refreshes all six leagues in parallel. If a refresh fails, the dev server uses the saved snapshot for that league.

| Command | What it does |
| --- | --- |
| `pnpm dev:fast` | Start the dev server using the saved snapshots |
| `pnpm test` | Run offline parser, snapshot, cache and formatting tests |
| `pnpm scrape` | Refresh all league snapshots |
| `pnpm scrape:<league>` | Refresh one league using its ID below |
| `pnpm build` | Run tests, refresh snapshots and build the site into `dist/` |
| `pnpm build:static` | Run tests and build from checked-in snapshots |
| `pnpm preview` | Serve the built site locally |

## Data sources

| ID | Promotion | Official source |
| --- | --- | --- |
| `ufc` | UFC | [Event listing and cards](https://www.ufc.com/events) |
| `pfl` | Professional Fighters League | [Event listing, cards and fight stats](https://pflmma.com/events) |
| `one` | ONE Championship | [Event listing and cards](https://www.onefc.com/events/) |
| `oktagon` | OKTAGON MMA | [Event listing and cards](https://oktagonmma.com/en/events/) |
| `bkfc` | Bare Knuckle Fighting Championship | [Event listing and cards](https://www.bkfc.com/events), plus stats linked by the promotion |
| `raf` | Real American Freestyle | [Event gallery and cards](https://www.realamericanfreestyle.com/events-gallery) |

Build scripts and browser loaders share parsers. Each promotion has a `public/<league>-events.json` snapshot. Refreshes update matching events and keep older cards in the archive. Announcements appear once the promotion publishes a dated fight card. Fighter photos, rankings, odds and finish details depend on what each source publishes.

The app displays saved cards immediately and checks for updates on a 30-minute interval and when you return to the tab. Use **Refresh** to request an update immediately. Development fetches through a same-origin route restricted to the listed sources. Static builds try a public CORS proxy and use saved data when live requests fail. Schedule regular snapshot builds for a static deployment that needs up-to-date cards.

## License and credits

The application code is licensed under the [MIT License](LICENSE). The bundled [Barlow Condensed](public/fonts/OFL-Barlow.txt), [Inter](public/fonts/OFL-Inter.txt) and [Oswald](public/fonts/OFL-Oswald.txt) fonts use the SIL Open Font License.

Promotion names, images and source content belong to their respective owners. Octagon·Live is an independent project with no affiliation with the listed promotions.

## Scheduled deployment

Connect the production branch to Cloudflare Pages at the domain root. Set
Node to 24.14.0, pnpm to 10.28.0, build command to `pnpm build` and output
directory to `dist`. Create a production deploy hook in Pages and save its
URL as the GitHub Actions secret `CLOUDFLARE_PAGES_DEPLOY_HOOK`. Keep the URL private.

Run **Refresh league snapshots** from Actions on the default branch. The
workflow requests a fresh deployment at 00:17, 06:17, 12:17 and 18:17 UTC.
A successful request confirms acceptance only. Check the Pages build log
and the six deployed JSON files to verify freshness. A failed scraper stops
the build so the previous successful deployment stays available.

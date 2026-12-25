// Runs all promotion scrapers in parallel before dev/build.
// With `--soft` (used by `pnpm dev`), a network failure keeps any existing
// valid snapshot on disk and warns instead of blocking the dev server.

import { access } from "node:fs/promises";
import { scrapeUfc, UFC_SNAPSHOT_PATH } from "./scrape-ufc.mjs";
import { scrapePfl, PFL_SNAPSHOT_PATH } from "./scrape-pfl.mjs";
import { scrapeOne, ONE_SNAPSHOT_PATH } from "./scrape-one.mjs";
import { scrapeOktagon, OKTAGON_SNAPSHOT_PATH } from "./scrape-oktagon.mjs";
import { scrapeBkfc, BKFC_SNAPSHOT_PATH } from "./scrape-bkfc.mjs";
import { scrapeRaf, RAF_SNAPSHOT_PATH } from "./scrape-raf.mjs";

const soft = process.argv.includes("--soft");

async function hasSnapshot(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function runOne(label, fn, snapshotPath) {
  try {
    await fn();
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (soft && (await hasSnapshot(snapshotPath))) {
      console.warn(
        `[${label}] Refresh skipped (${message}) — using existing snapshot.`
      );
      return true;
    }
    console.error(`[${label}] Refresh failed: ${message}`);
    return false;
  }
}

const results = await Promise.all([
  runOne("UFC", scrapeUfc, UFC_SNAPSHOT_PATH),
  runOne("PFL", scrapePfl, PFL_SNAPSHOT_PATH),
  runOne("ONE", scrapeOne, ONE_SNAPSHOT_PATH),
  runOne("OKTAGON", scrapeOktagon, OKTAGON_SNAPSHOT_PATH),
  runOne("BKFC", scrapeBkfc, BKFC_SNAPSHOT_PATH),
  runOne("RAF", scrapeRaf, RAF_SNAPSHOT_PATH),
]);

if (results.some((ok) => !ok)) {
  process.exit(1);
}

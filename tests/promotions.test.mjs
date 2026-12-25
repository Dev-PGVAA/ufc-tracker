import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";

import { allowedSource } from "../scripts/dev-scrape.mjs";
import { extractBkfcStatsUrl, parseBkfcEventPage } from "../src/lib/bkfc-parse.mjs";
import { parseOktagonEventPage } from "../src/lib/oktagon-parse.mjs";
import { parseOneEventPage } from "../src/lib/one-parse.mjs";
import { parsePflEventPage, enrichPflEvent } from "../src/lib/pfl-parse.mjs";
import { isEvents } from "../src/lib/scrape.ts";

const ld = (value) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
const date = "2026-12-19T15:00:00-05:00";
const now = Date.parse("2026-12-19T21:00:00Z");
const fighter = (name) => ({ name });

test("PFL parses a split card and matches richer results to reversed stats corners", () => {
  const html = ld({ "@graph": [{
    "@type": "SportsEvent", name: "PFL Test", startDate: date,
    subEvent: [
      { competitor: [fighter("Alex Test"), fighter("Ben Test")], description: "Winner: Alex Test by KO" },
      { competitor: [fighter("Chris Test"), fighter("Dan Test")], description: null },
    ],
  }] });
  const event = parsePflEventPage(html, "https://pflmma.com/event/pfl-test", now);
  assert.equal(event.date, "2026-12-19T20:00:00.000Z");
  assert.equal(event.state, "in");
  assert.deepEqual(event.fights.map((f) => f.state), ["post", "in"]);
  enrichPflEvent(event, [{
    fighter1_stats: { fighter_name: "Ben Test" },
    fighter2_stats: { fighter_name: "Alex Test" },
    WinnerResult: "blue", Status: "Finished", WeightClass: "Lightweight",
    WinBy: "KO", RoundTime: "Rd 1, 0:16",
  }]);
  assert.deepEqual(event.fights[0].fighters.map((f) => f.winner), [true, false]);
  assert.equal(event.fights[0].detail, "KO · Rd 1, 0:16");
  assert.equal(event.fights[0].weightClass, "Lightweight");
});

test("ONE keeps a single copy of each matchup and uses the source timezone", () => {
  const matchup = '<div class="event-matchup"><div class="title">Flyweight Muay Thai</div><div class="versus">Alex Test vs Ben Test</div></div>';
  const html = ld({ "@type": "Event", name: "ONE Friday Fights &amp; The Inner Circle", startDate: "2027-01-22T18:30:00+07:00" }) + matchup + matchup;
  const event = parseOneEventPage(html, "https://www.onefc.com/events/one-test/", now);
  assert.equal(event.name, "ONE Friday Fights & The Inner Circle");
  assert.equal(event.date, "2027-01-22T11:30:00.000Z");
  assert.equal(event.state, "pre");
  assert.equal(event.fights.length, 1);
  assert.equal(event.fights[0].weightClass, "Flyweight Muay Thai");
});

test("OKTAGON reads both corners and the finish from the event payload", () => {
  const queries = [
    { queryKey: ["events", "detail"], state: { data: { title: { en: "OKTAGON Test" }, startDate: date } } },
    { queryKey: ["events", "fightCard"], state: { data: [{ fights: [{
      fighter1: { firstName: "Alex", lastName: "Test" },
      fighter2: { firstName: "Ben", lastName: "Test" },
      weightClass: { title: "Lightweight" },
      result: "FIGHTER_2_WIN", resultType: "TKO", round: 2, time: "1:23",
    }] }] } },
  ];
  const payload = { props: { pageProps: { dehydratedState: { queries } } } };
  const event = parseOktagonEventPage(
    `<script id="__NEXT_DATA__">${JSON.stringify(payload)}</script>`,
    "https://oktagonmma.com/en/events/oktagon-test/",
    now
  );
  assert.equal(event.state, "post");
  assert.deepEqual(event.fights[0].fighters.map((f) => f.winner), [false, true]);
  assert.match(event.fights[0].detail, /TKO.*R2.*1:23/);
});

test("BKFC matches stats by fighter ID even with swapped corners", () => {
  const html = ld({ "@type": "Event", name: "BKFC Test", startDate: date }) +
    '<div data-AthleteRedUUID="a" data-AthleteBlueUUID="b" class="fight-card_wrapper">' +
    '<p class="fight-card_name">Alex Test</p><p class="fight-card_name">Ben Test</p></div>';
  const event = parseBkfcEventPage(html, "https://www.bkfc.com/events/bkfc-test", {
    Bouts: [{
      BoutID: 1, AthleteRedUUID: "b", AthleteBlueUUID: "a",
      RedResult: "win", BlueResult: "loss", WinMethod: "KO",
      RoundEnded: 1, RoundEndedTime: "0:49",
    }],
  }, now);
  assert.equal(event.state, "post");
  assert.deepEqual(event.fights[0].fighters.map((f) => f.winner), [false, true]);
  assert.equal(event.fights[0].detail, "KO · R1 0:49");
  const statsUrl = extractBkfcStatsUrl("https://xapi.mmareg.com/api/v2/bkfc/?type=json&amp;modifier=event-stats&amp;id=42");
  assert.equal(allowedSource(statsUrl), true);
  assert.equal(allowedSource("https://xapi.mmareg.com/api/v2/bkfc/?modifier=profile&id=42"), false);
});

for (const league of ["ufc", "pfl", "one", "oktagon", "bkfc", "raf"]) {
  test(`${league.toUpperCase()} snapshot contains usable cards and official event links`, async () => {
    const events = JSON.parse(await readFile(new URL(`../public/${league}-events.json`, import.meta.url), "utf8"));
    assert.ok(isEvents(events));
    assert.equal(new Set(events.map((e) => e.id)).size, events.length);
    assert.ok(events.every((e) => allowedSource(e.url)));
    assert.ok(events.some((e) => e.fights.some((f) => f.fighters.some((g) => g.winner))));
  });
}

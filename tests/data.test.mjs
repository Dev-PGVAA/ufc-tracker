import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isEvents, loadScrapedEvents, mapLimit, readEventsCache } from '../src/lib/scrape.ts';
import { initials, relativeTime } from '../src/lib/format.ts';
import { buildIcs } from '../src/lib/ics.ts';
import { parseEventsListing, parseUfcEventPage } from '../src/lib/ufc-parse.mjs';
import { parseRafDate, parseRafSitemap, parseRafEventPage } from '../src/lib/raf-parse.mjs';
import { allowedSource } from '../scripts/dev-scrape.mjs';
import { saveSnapshot } from '../scripts/save-snapshot.mjs';

const event = (id, name = id) => ({ id, name, shortName: name, date: '2026-10-04T00:00:00Z', state: 'pre', fights: [{id: `${id}-1`, fighters: [{name: 'A'}, {name: 'B'}]}] });

function storage(t) {
  const data = new Map();
  const previousFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  globalThis.fetch = async () => ({ok: true, json: async () => [event('next')]});
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {getItem: k => data.get(k), setItem: (k,v) => data.set(k,v)}});
  t.after(() => {
    globalThis.fetch = previousFetch;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  });
  return data;
}

test('saved schedule renders before a pending live refresh and survives its failure', async t => {
  storage(t);
  let rejectLive;
  const live = new Promise((_, reject) => { rejectLive = reject; });
  let published;
  const ready = new Promise(resolve => { published = resolve; });
  const result = loadScrapedEvents('test', '/snapshot', 1000, () => live, {onUpdate: published});
  assert.equal((await ready).events[0].id, 'next');
  rejectLive(new Error('proxy offline'));
  assert.deepEqual(await result, { events: [event('next')], stale: true });
});

test('updated snapshot wins over an older cached version; archive remains', async t => {
  const data = storage(t);
  data.set('test', JSON.stringify({savedAt: 1, events: [event('next', 'old'), event('archive')]}));
  const result = await loadScrapedEvents('test', '/snapshot', 1000, async () => {throw new Error('offline');});
  assert.equal(result.events.find(e => e.id === 'next').name, 'next');
  assert.equal(result.events.length, 2);
});

test('force refresh bypasses fresh cache and incomplete loads do not replace it', async t => {
  const data = storage(t);
  data.set('test', JSON.stringify({savedAt: Date.now(), events: [event('cached')]}));
  let calls = 0;
  const live = async () => {calls++; return { events: [event('live')], stale: true };};
  assert.ok((await loadScrapedEvents('test', '/snapshot', 1000, live)).events.some(e => e.id === 'cached'));
  assert.equal(calls, 0);
  assert.equal((await loadScrapedEvents('test', '/snapshot', 1000, live, {force: true})).stale, true);
  assert.equal(calls, 1);
  assert.equal(readEventsCache('test').events[0].id, 'cached');
});

test('malformed cached cards cannot crash the board', async t => {
  const data = storage(t);
  data.set('test', JSON.stringify({savedAt: Date.now(), events: [{id: 'broken'}]}));
  assert.equal(readEventsCache('test'), null);
  assert.equal(isEvents([ {...event('broken'), fights: []} ]), false);
});

test('mapLimit bounds concurrency and preserves output order', async () => {
  let active = 0;
  let peak = 0;
  const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5));
    active--;
    return n * 10;
  });
  assert.equal(peak, 2);
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60]);
});

test('empty scrape preserves disk snapshot and updates preserve the archive', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ufc-data-test-'));
  const path = join(dir, 'events.json');
  try {
    await writeFile(path, JSON.stringify([event('archive'), event('next', 'old')]));
    const original = await readFile(path, 'utf8');
    await assert.rejects(saveSnapshot(path, []), /preserved/);
    assert.equal(await readFile(path, 'utf8'), original);
    await saveSnapshot(path, [event('next', 'updated')]);
    const saved = JSON.parse(await readFile(path, 'utf8'));
    assert.equal(saved.length, 2);
    assert.equal(saved.find(e => e.id === 'next').name, 'updated');
  } finally { await rm(dir, {recursive: true}); }
});

const bout = (result = '') => `<div class="c-listing-fight"><div class="c-listing-fight__corner-body--red">${result}</div><div class="c-listing-fight__corner-body--blue"></div>`;
test('UFC rejects unknown dates and distinguishes partially completed cards', t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-10-04T01:00:00Z'));
  const url = 'https://www.ufc.com/event/ufc-332';
  const html = '<h1>UFC 332</h1>' + bout('c-listing-fight__outcome--win') + bout();
  assert.equal(parseUfcEventPage(html, url), null);
  const parsed = parseUfcEventPage(html, url, {timestamp: 1791072000});
  assert.equal(parsed.state, 'in');
  assert.deepEqual(parsed.fights.map(f => f.state), ['post', 'in']);
});

test('UFC preserves empty rank slots so single-ranked bouts never copy rank onto opponents', () => {
  const url = 'https://www.ufc.com/event/ufc-335';
  const fightRedRanked = `<div class="c-listing-fight" data-fmid="1">
    <div class="c-listing-fight__ranks-row"><div class="c-listing-fight__corner-rank"><span>#10</span></div><div class="c-listing-fight__corner-rank"></div></div>
    <div class="c-listing-fight__corner-name c-listing-fight__corner-name--red"><span class="c-listing-fight__corner-given-name">Henry</span><span class="c-listing-fight__corner-family-name">Cejudo</span></div>
    <div class="c-listing-fight__corner-name c-listing-fight__corner-name--blue"><span class="c-listing-fight__corner-given-name">Payton</span><span class="c-listing-fight__corner-family-name">Talbott</span></div>
    <div class="c-listing-fight__ranks-row"><div class="c-listing-fight__corner-rank"><span>#10</span></div><div class="c-listing-fight__corner-rank"></div></div>
  </div>`;
  const fightBlueRanked = `<div class="c-listing-fight" data-fmid="2">
    <div class="c-listing-fight__ranks-row"><div class="c-listing-fight__corner-rank"></div><div class="c-listing-fight__corner-rank"><span>#5</span></div></div>
    <div class="c-listing-fight__corner-name c-listing-fight__corner-name--red"><span class="c-listing-fight__corner-given-name">Raul</span><span class="c-listing-fight__corner-family-name">Rosas Jr.</span></div>
    <div class="c-listing-fight__corner-name c-listing-fight__corner-name--blue"><span class="c-listing-fight__corner-given-name">Kai</span><span class="c-listing-fight__corner-family-name">Kamaka III</span></div>
    <div class="c-listing-fight__ranks-row"><div class="c-listing-fight__corner-rank"></div><div class="c-listing-fight__corner-rank"><span>#5</span></div></div>
  </div>`;
  const parsed = parseUfcEventPage('<h1>UFC 335</h1>' + fightRedRanked + fightBlueRanked, url, { timestamp: 1800000000 });
  assert.deepEqual(parsed.fights[0].fighters.map(f => f.rank), ['#10', undefined]);
  assert.deepEqual(parsed.fights[1].fighters.map(f => f.rank), [undefined, '#5']);
  assert.deepEqual(parsed.fights[1].fighters.map(f => f.shortName), ['Rosas Jr.', 'Kamaka III']);
});

test('UFC avoids duplicate titles and parses draw/NC outcomes cleanly', () => {
  const url = 'https://www.ufc.com/event/ufc-freedom-250';
  const drawBout = `<div class="c-listing-fight" data-fmid="9">
    <div class="c-listing-fight__corner-body--red"><div class="c-listing-fight__outcome--draw">Draw</div></div>
    <div class="c-listing-fight__corner-body--blue"><div class="c-listing-fight__outcome--draw">Draw</div></div>
    <div class="c-listing-fight__result-text method">Decision - Majority</div>
    <div class="c-listing-fight__result-text round">3</div>
    <div class="c-listing-fight__result-text time">5:00</div>
  </div>`;
  const parsed = parseUfcEventPage('<h1>UFC Freedom 250</h1>' + drawBout, url, {
    headline: 'UFC Freedom 250',
    timestamp: 1781481600,
  });
  assert.equal(parsed.name, 'UFC Freedom 250');
  assert.equal(parsed.state, 'post');
  assert.equal(parsed.fights[0].state, 'post');
  assert.deepEqual(parsed.fights[0].fighters.map(f => f.winner), [false, false]);
  assert.equal(parsed.fights[0].detail, 'Draw · Decision - Majority · R3 5:00');

  const listing = parseEventsListing(
    `<article class="c-card-event--result"><h3 class="c-card-event--result__headline"><a href="https://www.ufc.com/event/ufc-335#main">UFC 335</a></h3><div data-main-card-timestamp="1800000000"></div></article>`
  );
  assert.equal(listing[0].url, 'https://www.ufc.com/event/ufc-335');
});

test('development fetch route only accepts official event sources', () => {
  assert.equal(allowedSource('https://www.ufc.com/event/ufc-332'), true);
  assert.equal(allowedSource('https://www.realamericanfreestyle.com/sitemap.xml'), true);
  for (const url of ['http://127.0.0.1:8080', 'https://www.ufc.com.evil.test/events', 'https://www.ufc.com@evil.test/events', 'https://www.ufc.com/admin']) {
    assert.equal(allowedSource(url), false);
  }
});

test('RAF dates handle full and abbreviated months, regional timezones, and reject invalid dates', () => {
  assert.equal(parseRafDate('October 23, 2026 9:00 PM'), '2026-10-24T01:00:00.000Z');
  assert.equal(parseRafDate('Oct 23, 2026 9:00 PM EST'), '2026-10-24T01:00:00.000Z');
  assert.equal(parseRafDate('Nov 28, 2026 7:00 PM CST'), '2026-11-29T01:00:00.000Z');
  assert.equal(parseRafDate('Feb 28, 2026 9:00 PM MST'), '2026-03-01T04:00:00.000Z');
  assert.equal(parseRafDate('Jul 11, 2026 12:00 PM GET'), '2026-07-11T08:00:00.000Z');
  assert.equal(parseRafDate('December 20, 2025 7:00 PM'), '2025-12-21T00:00:00.000Z');
  assert.equal(parseRafDate('February 30, 2026 8:00 PM'), undefined);
  assert.equal(parseRafDate('SUMMER 2027'), undefined);
  assert.equal(parseRafDate('Oct 23, 2026 9:00 PM BOGUS'), undefined);
});

test('RAF translated sitemap entries cannot create duplicate events', () => {
  const xml = '<loc>https://www.realamericanfreestyle.com/events/raf14</loc><loc>https://www.realamericanfreestyle.com/ru/events/raf14</loc><loc>https://www.realamericanfreestyle.com/events/raf14/</loc>';
  assert.deepEqual(parseRafSitemap(xml), ['https://www.realamericanfreestyle.com/events/raf14']);
});

test('RAF redesigned pages retain nested names, winner, regional timezones, divisions, and dual-country alignment', () => {
  const html = `<section class="section-33"><div class="div-block-446"><div class="eyebrow-new">Nov 28, 2026 7:00 PM</div><div class="eyebrow-new">CST</div></div><h1 class="heading-24">Tsarukyan vs Danis</h1><div class="div-block-449"><div class="eyebrow-new">Chicago, IL</div></div></section>
  <div class="div-block-453"><div class="text-block-86">Strawweight</div><div class="awthlete-name"><span>Arman Tsarukyan</span></div><div class="awthlete-name">vs</div><div class="aathlete-name">Raúl Rosas Jr.</div><div class="text-block-93">WIN</div><div class="text-block-93">LOSS</div>
    <div class="div-block-466"><div class="div-block-467"><img src="https://cdn.example/arm.png" class="image-50"/><div class="text-block-87">ARM</div><div class="text-block-87">GEO</div></div><div class="div-block-467"><div class="text-block-87">MEX</div><img src="https://cdn.example/mex.png" class="image-50"/></div></div>
  </div>`;
  const ev = parseRafEventPage(html, 'https://www.realamericanfreestyle.com/events/raf15', Date.parse('2026-11-29T02:00Z'));
  assert.equal(ev.date, '2026-11-29T01:00:00.000Z');
  assert.equal(ev.venue.city, 'Chicago, IL');
  assert.equal(ev.state, 'post');
  assert.equal(ev.fights[0].weightClass, 'Strawweight');
  assert.deepEqual(ev.fights[0].fighters.map(f => [f.name, f.shortName, f.country, f.winner]), [
    ['Arman Tsarukyan', 'Tsarukyan', 'ARM', true],
    ['Raúl Rosas Jr.', 'Rosas Jr.', 'MEX', false],
  ]);
  assert.equal(parseRafEventPage('<html>blocked</html>', ev.url), null);
});

test('format and ICS helpers handle live times, single-name initials, and RFC 5545 line endings', () => {
  assert.equal(relativeTime('2026-10-04T00:00:00Z', Date.parse('2026-10-04T00:00:00Z')), 'Live now');
  assert.equal(relativeTime('2026-10-04T00:00:30Z', Date.parse('2026-10-04T00:00:00Z')), 'in <1m');
  assert.equal(initials('Sumudaerji'), 'SU');
  assert.equal(initials('Arman Tsarukyan'), 'AT');
  const ics = buildIcs({
    id: 'ufc-332',
    name: 'UFC 332: A, B; C',
    shortName: 'UFC 332',
    date: '2026-10-04T00:00:00Z',
    state: 'pre',
    fights: [{ id: '1', weightClass: 'Lightweight', state: 'pre', date: '2026-10-04T00:00:00Z', detail: '', isMain: true, rounds: 5, fighters: [{ name: 'A', shortName: 'A', winner: false }, { name: 'B', shortName: 'B', winner: false }] }],
  });
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('SUMMARY:UFC 332: A\\, B\\; C\r\n'));
});

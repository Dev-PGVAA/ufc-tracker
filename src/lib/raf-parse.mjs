// Shared by the browser loader and build scraper. Supports both generations
// of the official Webflow event template without depending on browser DOM APIs.
export const RAF_ORIGIN = "https://www.realamericanfreestyle.com";

const WEIGHTS = new Set([
  "catchweight", "cactchweight", "strawweight", "flyweight", "bantamweight",
  "featherweight", "lightweight", "welterweight", "middleweight",
  "light heavyweight", "cruiserweight", "heavyweight",
]);

const MONTHS = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const TIMEZONES = {
  ET: "America/New_York",
  EST: "America/New_York",
  EDT: "America/New_York",
  CT: "America/Chicago",
  CST: "America/Chicago",
  CDT: "America/Chicago",
  MT: "America/Denver",
  MST: "America/Denver",
  MDT: "America/Denver",
  PT: "America/Los_Angeles",
  PST: "America/Los_Angeles",
  PDT: "America/Los_Angeles",
  GET: "Asia/Tbilisi",
  MSK: "Europe/Moscow",
  UTC: "UTC",
  GMT: "UTC",
};

const SUFFIX_RE = /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i;

function decode(value = "") {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#(?:x27|0?39);/gi, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

const text = (html = "") => decode(html.replace(/<[^>]*>/g, " "))
  .replace(/\s+/g, " ").trim();

function shortName(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && SUFFIX_RE.test(parts[parts.length - 1])) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1] || name;
}

function attribute(tag, name) {
  return decode(tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1] ?? "");
}

function hasClass(tag, name) {
  return attribute(tag, "class").split(/\s+/).includes(name);
}

// Preserve nested container boundaries: a regular expression ending at the
// first </div> would omit names, result tags, or the second corner.
function elements(html, className, tagName) {
  const out = [];
  const opening = /<([a-z][\w-]*)\b[^>]*>/gi;
  for (const match of html.matchAll(opening)) {
    const tag = match[1].toLowerCase();
    if ((tagName && tag !== tagName) || !hasClass(match[0], className)) continue;
    const start = match.index + match[0].length;
    if (tag === "img" || /\/\s*>$/.test(match[0])) {
      out.push({ tag: match[0], html: "" });
      continue;
    }
    const nested = new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi");
    nested.lastIndex = start;
    let depth = 1;
    let token;
    while ((token = nested.exec(html))) {
      depth += token[0].startsWith("</") ? -1 : 1;
      if (depth === 0) {
        out.push({ tag: match[0], html: html.slice(start, token.index) });
        break;
      }
    }
  }
  return out;
}

const first = (html, className, tagName) => elements(html, className, tagName)[0];
const classText = (html, className, tagName) => text(first(html, className, tagName)?.html);
const visible = (element) => Boolean(element) &&
  !hasClass(element.tag, "w-condition-invisible") && !hasClass(element.tag, "w-dyn-bind-empty") &&
  !/\bhidden(?:\s|=|>)/i.test(element.tag) && !/display\s*:\s*none/i.test(element.tag);

/** Canonical English event pages only; translations have the same event ids. */
export function parseRafSitemap(xml) {
  const urls = new Set();
  for (const match of xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)) {
    try {
      const url = new URL(decode(match[1].trim()));
      if (url.origin !== RAF_ORIGIN || !/^\/events\/[^/]+\/?$/.test(url.pathname)) continue;
      urls.add(`${url.origin}${url.pathname.replace(/\/$/, "")}`);
    } catch { /* Ignore malformed sitemap entries. */ }
  }
  return [...urls];
}

/**
 * Parse RAF event dates (full or abbreviated month names) with optional time
 * and timezone abbreviation, defaulting to US Eastern time when omitted.
 */
export function parseRafDate(raw) {
  const match = text(raw).match(
    /^([A-Za-z]+)\.?\s+(\d{1,2}),\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})\s*(AM|PM))?(?:\s+([A-Z]{2,4}))?$/i
  );
  if (!match) return undefined;
  const month = MONTHS[match[1].toLowerCase()];
  const day = Number(match[2]);
  const year = Number(match[3]);
  const hour12 = match[4] ? Number(match[4]) : 12;
  const minute = Number(match[5] ?? 0);
  const tzKey = match[7]?.toUpperCase();
  const timeZone = tzKey ? TIMEZONES[tzKey] : "America/New_York";
  if (month === undefined || !timeZone || day < 1 || hour12 < 1 || hour12 > 12 || minute > 59) {
    return undefined;
  }
  const hour = match[4] ? hour12 % 12 + (match[6].toUpperCase() === "PM" ? 12 : 0) : 12;
  const target = Date.UTC(year, month, day, hour, minute);
  const calendar = new Date(target);
  if (calendar.getUTCMonth() !== month || calendar.getUTCDate() !== day) return undefined;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  let instant = target;
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
    const local = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour) % 24, Number(parts.minute), Number(parts.second),
    );
    if (local === target) return new Date(instant).toISOString();
    instant += target - local;
  }
  return undefined;
}

function fighter(name, photo, flag, country, winner) {
  return { name, shortName: shortName(name), photo, flag, country, winner };
}

function parseBout(html, slug, index, date, current) {
  const labels = elements(html, current ? "text-block-86" : "event-card_card-eyebrow").map((el) => text(el.html));
  const rawWeight = labels.find((label) => WEIGHTS.has(label.toLowerCase().replace(/ crossover$/, "")));
  const weightClass = !rawWeight || /^cactchweight$/i.test(rawWeight) ? "Catchweight" : rawWeight;
  let names, outcomes, photos, flags, countries;
  if (current) {
    names = [
      elements(html, "awthlete-name").map((el) => text(el.html)).find((value) => value && value.toLowerCase() !== "vs"),
      classText(html, "aathlete-name"),
    ];
    outcomes = elements(html, "text-block-93").filter(visible).map((el) => text(el.html).toUpperCase());
    photos = ["image-52", "image-53"].map((name) => attribute(first(html, name, "img")?.tag ?? "", "src") || undefined);
    // Scope country + flag lookup to the first stats row's two corner columns
    // so dual-citizenship entries on one fighter can't spill into the opponent.
    const countryRow = first(html, "div-block-466")?.html;
    const countryCols = countryRow ? elements(countryRow, "div-block-467") : [];
    if (countryCols.length >= 2) {
      flags = countryCols.slice(0, 2).map((col) => attribute(first(col.html, "image-50", "img")?.tag ?? "", "src") || undefined);
      countries = countryCols.slice(0, 2).map((col) => {
        const el = elements(col.html, "text-block-87").find(visible);
        return el ? text(el.html) || undefined : undefined;
      });
    } else {
      flags = elements(html, "image-50", "img").map((el) => attribute(el.tag, "src") || undefined);
      countries = elements(html, "text-block-87").filter(visible).slice(0, 2).map((el) => text(el.html) || undefined);
    }
  } else {
    const wrappers = elements(html, "event-card_athlete-name-wrapper");
    names = wrappers.map((el) => classText(el.html, "event-card_card-heading-text"));
    outcomes = wrappers.map((el) => visible(first(el.html, "win-tag")) ? "WIN" : "");
    photos = elements(html, "event-card_fighter-image", "img").filter((el) => !hasClass(el.tag, "mobile")).map((el) => attribute(el.tag, "src") || undefined);
    flags = elements(html, "flag-icon", "img").map((el) => attribute(el.tag, "src") || undefined);
    countries = [];
  }
  if (!names[0] || !names[1]) return null;
  const decided = outcomes.some((value) => ["WIN", "LOSS", "DRAW", "NC", "NO CONTEST"].includes(value));
  const detail = decided
    ? outcomes.includes("DRAW")
      ? "Draw"
      : outcomes.some((value) => value === "NC" || value === "NO CONTEST")
        ? "No Contest"
        : "Final"
    : "";
  return {
    id: `${slug}-${index}`, weightClass, state: decided ? "post" : "pre", date,
    detail,
    fighters: [0, 1].map((i) => fighter(names[i], photos[i], flags[i], countries[i], outcomes[i] === "WIN")),
    isMain: labels.some((label) => label.toLowerCase() === "main event"),
    rounds: 3,
  };
}

/** Reject undated or empty pages instead of inventing a start time. */
export function parseRafEventPage(html, url, now = Date.now()) {
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop();
  const currentHeader = first(html, "section-33", "section")?.html;
  const current = Boolean(currentHeader);
  const dateRaw = current
    ? classText(currentHeader, "div-block-446") || classText(currentHeader, "eyebrow-new")
    : classText(first(html, "events-date-wrapper")?.html ?? "", "eyebrow_text");
  const date = parseRafDate(dateRaw);
  if (!date) return null;
  const headline = current ? classText(currentHeader, "heading-24", "h1") : classText(html, "g_header_heading", "h1");
  const city = current
    ? classText(first(currentHeader, "div-block-449")?.html ?? "", "eyebrow-new")
    : classText(html, "g_header_subheading-wrapper");
  const cards = elements(html, current ? "div-block-453" : "event-card_card");
  const fights = cards.map((card, i) => parseBout(card.html, slug, i, date, current)).filter(Boolean);
  if (!fights.length) return null;
  if (!fights.some((fight) => fight.isMain)) fights[0].isMain = true;
  const start = Date.parse(date);
  const pastTag = !current && visible(first(html, "past-event-tag"));
  const allDecided = fights.every((fight) => fight.state === "post");
  const state = pastTag || allDecided || now - start >= 12 * 60 * 60 * 1000
    ? "post" : now >= start || fights.some((fight) => fight.state === "post") ? "in" : "pre";
  if (state === "post") {
    for (const fight of fights) {
      fight.state = "post";
      fight.detail ||= "Final";
    }
  }
  const shortName = classText(html, "event-nav_logo-text") || slug.toUpperCase().replace(/-/g, " ");
  const name =
    headline && headline.toLowerCase() !== shortName.toLowerCase()
      ? `${shortName} | ${headline}`
      : shortName;
  return {
    id: slug, name,
    shortName, date, state, url,
    venue: city ? { city } : undefined, broadcast: "Fox Nation", fights,
  };
}

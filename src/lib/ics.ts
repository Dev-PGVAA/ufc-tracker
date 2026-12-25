import type { MmaEvent } from "@/types";

// Generates an .ics (iCalendar) file for an event and hands it to the browser
// as a download — works with Apple/Google/Outlook calendars, no backend.

const EVENT_DURATION_MS = 4 * 60 * 60 * 1000; // typical full card ≈ 4h

/** ICS text fields escape backslashes, commas, semicolons and newlines. */
function esc(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/[,;]/g, (c) => `\\${c}`)
    .replace(/\r?\n/g, "\\n");
}

/** UTC "basic" format: 20260718T200000Z. */
function icsDate(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildIcs(event: MmaEvent): string {
  const start = new Date(event.date).getTime();
  const place = [event.venue?.name, event.venue?.city, event.venue?.country]
    .filter(Boolean)
    .join(", ");
  const card = event.fights
    .map((f) => `${f.fighters[0].name} vs ${f.fighters[1].name} (${f.weightClass})`)
    .join("\n");

  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Octagon Live//Fight Tracker//EN",
      "BEGIN:VEVENT",
      `UID:${event.id}@octagon-live`,
      `DTSTAMP:${icsDate(Date.now())}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(start + EVENT_DURATION_MS)}`,
      `SUMMARY:${esc(event.name)}`,
      place && `LOCATION:${esc(place)}`,
      `DESCRIPTION:${esc(card)}`,
      event.url && `URL:${event.url}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .filter(Boolean)
      .join("\r\n") + "\r\n"
  );
}

/** Trigger a client-side download of the event as an .ics file. */
export function downloadEventIcs(event: MmaEvent): void {
  const blob = new Blob([buildIcs(event)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug =
    event.shortName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || event.id;
  a.href = url;
  a.download = `${slug}.ics`;
  a.click();
  // Defer revocation so Safari/Firefox can finish reading the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

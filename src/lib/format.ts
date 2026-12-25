// Small, dependency-free date/time helpers used across the UI.

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  done: boolean;
}

export function countdownTo(iso: string, now: number = Date.now()): Countdown {
  const diff = new Date(iso).getTime() - now;
  if (!Number.isFinite(diff) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, done: true };
  }
  const seconds = Math.floor(diff / 1000) % 60;
  const minutes = Math.floor(diff / (1000 * 60)) % 60;
  const hours = Math.floor(diff / (1000 * 60 * 60)) % 24;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  return { days, hours, minutes, seconds, done: false };
}

const DATE_FMT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});

const TIME_FMT = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

const FULL_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

export function formatDate(iso: string): string {
  return DATE_FMT.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return TIME_FMT.format(new Date(iso));
}

export function formatFullDate(iso: string): string {
  return FULL_DATE_FMT.format(new Date(iso));
}

export function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

/** Short relative label until an event, e.g. "in 3d 4h", "in 12m", "in <1m", "Live now". */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  if (!Number.isFinite(diff) || diff <= 0) return "Live now";
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "in <1m";
  if (mins < 60) return `in ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `in ${hours}h ${mins % 60}m`;
  const days = Math.floor(hours / 24);
  return `in ${days}d ${hours % 24}h`;
}

export interface RecordStats {
  wins: number;
  losses: number;
  draws: number;
  total: number;
  /** Win percentage 0–100, rounded. */
  winPct: number;
}

/** Parse an MMA record string like "19-3-0" or "19-3" into win-rate stats. */
export function parseRecord(record?: string): RecordStats | null {
  if (!record) return null;
  const nums = record.match(/\d+/g);
  if (!nums || nums.length < 2) return null;
  const wins = Number(nums[0]);
  const losses = Number(nums[1]);
  const draws = nums.length > 2 ? Number(nums[2]) : 0;
  const total = wins + losses + draws;
  if (total === 0) return null;
  return { wins, losses, draws, total, winPct: Math.round((wins / total) * 100) };
}

/** Monogram initials fallback when a fighter photo is unavailable. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return parts
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

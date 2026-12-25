// Followed fighters, persisted in localStorage and shared across both league
// tabs. Keyed by fighter name — the scraped feeds have no stable cross-league
// ids, and names are what the user actually recognizes.

const STORAGE_KEY = "octagon:favorites:v1";

type Listener = () => void;

const listeners = new Set<Listener>();

// Immutable snapshot, replaced on every change — safe for useSyncExternalStore.
let snapshot: ReadonlySet<string> = load();

function load(): ReadonlySet<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const names = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(names) ? names.filter((n) => typeof n === "string") : []);
  } catch {
    return new Set();
  }
}

function persist(next: ReadonlySet<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // Storage blocked — favorites still work for the session, just unsaved.
  }
}

function notify(): void {
  for (const l of listeners) l();
}

// Keep followed fighters in sync across open tabs.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY) return;
    snapshot = load();
    notify();
  });
}

export function getFavorites(): ReadonlySet<string> {
  return snapshot;
}

export function toggleFavorite(name: string): void {
  const next = new Set(snapshot);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  snapshot = next;
  persist(next);
  notify();
}

export function subscribeFavorites(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

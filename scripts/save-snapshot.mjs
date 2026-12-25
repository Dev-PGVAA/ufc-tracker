import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

// A blocked source or changed parser must never erase the working fallback.
export async function saveSnapshot(path, fresh) {
  if (!fresh.length) throw new Error("No events parsed; existing snapshot was preserved");
  let previous = [];
  try {
    const parsed = JSON.parse(await readFile(path, "utf8"));
    if (Array.isArray(parsed)) previous = parsed;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const byId = new Map(previous.map((event) => [event.id, event]));
  for (const event of fresh) byId.set(event.id, event);
  const events = [...byId.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(events, null, 2));
  return events.length;
}

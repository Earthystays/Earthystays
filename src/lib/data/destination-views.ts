import { readJson, writeJson, readJsonSync } from "@/lib/storage";

const FILE = "destination-views.json";
const KEEP_MS = 60 * 24 * 60 * 60 * 1000; // 60 days
const RECENT_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/** City key (`${stateSlug}/${citySlug}`) → array of view timestamps
 *  (epoch ms). Events older than 60 days are pruned on write. Mirrors
 *  villa-views.ts — see that file for the full rationale. */
export type ViewStore = Record<string, number[]>;

export async function recordView(key: string): Promise<void> {
  if (!key) return;
  const store = await readJson<ViewStore>(FILE, {});
  const now = Date.now();
  const events = (store[key] ?? []).filter((t) => now - t < KEEP_MS);
  events.push(now);
  store[key] = events;
  await writeJson(FILE, store);
}

/** Weighted view score for ranking. Views in the last 30 days count
 *  double, older views (still within the 60-day window) count single.
 *  A destination with no views returns 0 — sorts last among unviewed ties. */
export function getViewScoresSync(): Record<string, number> {
  const store = readJsonSync<ViewStore>(FILE, {});
  const now = Date.now();
  const scores: Record<string, number> = {};
  for (const [key, events] of Object.entries(store)) {
    let score = 0;
    for (const t of events) {
      const age = now - t;
      if (age > KEEP_MS) continue;
      score += age < RECENT_MS ? 2 : 1;
    }
    scores[key] = score;
  }
  return scores;
}

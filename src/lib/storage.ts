import { promises as fs } from "fs";
import fsSync from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");

export function readJsonSync<T>(filename: string, fallback: T): T {
  try {
    const txt = fsSync.readFileSync(path.join(DATA_DIR, filename), "utf-8");
    return JSON.parse(txt) as T;
  } catch {
    return fallback;
  }
}

export async function readJson<T>(filename: string, fallback: T): Promise<T> {
  try {
    const txt = await fs.readFile(path.join(DATA_DIR, filename), "utf-8");
    return JSON.parse(txt) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson<T>(filename: string, data: T): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  // Write to a temp file and rename: rename is atomic, so a concurrent writer
  // can never interleave partial content into the store (last writer wins whole).
  const target = path.join(DATA_DIR, filename);
  const tmp = `${target}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmp, target);
}

export async function appendJson<T>(filename: string, item: T): Promise<void> {
  await withFileLock(filename, async () => {
    const existing = await readJson<T[]>(filename, []);
    existing.unshift(item); // newest first
    await writeJson(filename, existing);
  });
}

const fileLocks = new Map<string, Promise<unknown>>();

/**
 * Serializes read-modify-write sequences against the same file within this
 * process. `writeJson`'s atomic rename only guarantees a reader never sees a
 * half-written file — it says nothing about two concurrent callers who each
 * read the old contents, mutate their own copy, and write it back: whichever
 * write lands last silently discards the other's change (e.g. two wishlist
 * toggles for different villas landing close together, reproduced
 * 2027-01-02). Wrap the whole read-mutate-write critical section per file so
 * concurrent callers queue instead of racing.
 */
export async function withFileLock<T>(filename: string, fn: () => Promise<T>): Promise<T> {
  const prior = fileLocks.get(filename) ?? Promise.resolve();
  const run = prior.then(fn, fn);
  // Swallow rejections in the chain itself (not in what callers observe) so
  // one failed mutation doesn't wedge every later caller for this file.
  fileLocks.set(
    filename,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

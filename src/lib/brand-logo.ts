/**
 * The official logo (public/brand/logo.png) is 1200×937 / 172KB — fine for
 * the website, too large to embed inline in a PDF or email. Resizes it down
 * on demand via sharp (already a transitive dependency of next's own image
 * optimizer — not a new native binary) and returns a data URI, cached in
 * memory per process since the source file never changes at runtime.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const LOGO_PATH = path.join(process.cwd(), "public", "brand", "logo.png");
const cache = new Map<number, Promise<string>>();

export function getLogoDataUri(targetWidthPx: number): Promise<string> {
  const cached = cache.get(targetWidthPx);
  if (cached) return cached;

  const promise = (async () => {
    const source = await readFile(LOGO_PATH);
    const resized = await sharp(source)
      .resize({ width: targetWidthPx, withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return `data:image/png;base64,${resized.toString("base64")}`;
  })();

  cache.set(targetWidthPx, promise);
  return promise;
}

import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { getVillaBySlug } from "@/lib/data/villas";

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

/**
 * WhatsApp/Facebook/Twitter link previews expect a 1.91:1 landscape image
 * (1200x630). Villa hero photos are uploaded at whatever aspect ratio the
 * host shot them in — often portrait (e.g. 1200x1800) — and were being fed
 * straight into openGraph.images with no crop and no declared dimensions at
 * all, so the preview rendered as a huge, awkwardly tall image dominating
 * the chat (flagged directly, compared against a competitor's clean,
 * compact preview card). This crops on demand instead of baking a
 * derivative into every upload — one request per villa per day at most,
 * given the cache header below.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const villa = getVillaBySlug(slug);
  const src = villa?.images[0]?.src;
  if (!src) return new NextResponse("Not found", { status: 404 });

  let input: Buffer;
  try {
    input = await fs.readFile(path.join(process.cwd(), "public", src));
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  const jpeg = await sharp(input)
    .resize(OG_WIDTH, OG_HEIGHT, { fit: "cover", position: "attention" })
    .jpeg({ quality: 82 })
    .toBuffer();

  return new NextResponse(new Uint8Array(jpeg), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=86400, s-maxage=86400",
    },
  });
}

import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
import { getCurrentUser } from "@/lib/session";
import { resolveReviewRequestByToken } from "@/lib/reviews/request-service";

/** Review photo uploads — same sharp pipeline as host uploads. Two ways in:
 *  a signed-in guest (the existing self-serve review flow), OR a valid
 *  review-request `token` form field (the automated post-checkout flow,
 *  Phase 1 — those guests normally have no site session at all). Neither
 *  path is more trusted than the other; both get the exact same pipeline. */
const MAX_IMAGE_EDGE_PX = 1600;
const JPEG_QUALITY = 78;
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "reviews");
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function safeName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "photo"
  );
}

export async function POST(req: Request) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid form data" }, { status: 400 });
  }

  const user = await getCurrentUser();
  if (!user) {
    const token = formData.get("token");
    const resolved = typeof token === "string" && token ? await resolveReviewRequestByToken(token) : null;
    if (!resolved || resolved.kind !== "ok") {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  const files = formData.getAll("file").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ ok: false, error: "No files received" }, { status: 400 });
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  const uploaded: Array<{ url: string; name: string; size: number }> = [];
  for (const file of files) {
    if (!IMAGE_TYPES.includes(file.type)) {
      return NextResponse.json(
        { ok: false, error: `Unsupported file type: ${file.type}` },
        { status: 415 },
      );
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: `File too large (max 10MB): ${file.name} is ${(file.size / 1024 / 1024).toFixed(1)}MB`,
        },
        { status: 413 },
      );
    }
    const base = path.basename(file.name, path.extname(file.name));
    const id = crypto.randomBytes(4).toString("hex");
    const inputBuffer = Buffer.from(await file.arrayBuffer());

    let outputBuffer: Buffer;
    try {
      outputBuffer = await sharp(inputBuffer)
        .rotate()
        .resize({
          width: MAX_IMAGE_EDGE_PX,
          height: MAX_IMAGE_EDGE_PX,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
        .toBuffer();
    } catch (err) {
      console.error("[review upload] sharp compression failed", file.name, err);
      return NextResponse.json(
        { ok: false, error: `Could not process image: ${file.name}` },
        { status: 422 },
      );
    }

    const filename = `${Date.now()}-${id}-${safeName(base)}.jpg`;
    await fs.writeFile(path.join(UPLOAD_DIR, filename), outputBuffer);
    uploaded.push({
      url: `/uploads/reviews/${filename}`,
      name: file.name,
      size: outputBuffer.length,
    });
  }

  return NextResponse.json({ ok: true, files: uploaded });
}

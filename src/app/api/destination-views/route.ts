import { NextRequest, NextResponse } from "next/server";
import { recordView } from "@/lib/data/destination-views";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let key = "";
  try {
    const body = await req.json();
    if (typeof body?.key === "string") key = body.key.trim();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!key || !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(key)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  await recordView(key);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { setManualAvailability } from "@/lib/data/availability-desk";

export async function POST(req: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const result = await setManualAvailability(body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json(result.data);
}

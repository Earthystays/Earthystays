import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { searchAvailability } from "@/lib/data/availability-desk";

export async function POST(req: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { checkIn, checkOut, adults, children, propertyTypes, locations } = body;

  if (!checkIn || !checkOut) {
    return NextResponse.json({ error: "checkIn and checkOut are required" }, { status: 400 });
  }

  const result = await searchAvailability({ checkIn, checkOut, adults, children, propertyTypes, locations });
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }
  return NextResponse.json(result);
}

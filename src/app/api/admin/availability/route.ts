import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { BULK_SEARCH_TIMEOUT_MS, searchAvailability } from "@/lib/data/availability-desk";

export async function POST(req: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { checkIn, checkOut, adults, children, propertyTypes, locations } = body;

  if (!checkIn || !checkOut) {
    return NextResponse.json({ error: "checkIn and checkOut are required" }, { status: 400 });
  }

  // This route backs the admin bulk Availability & Pricing page, which can
  // search the whole portfolio at once — give it the longer timeout meant
  // for that, not the short one sized for a handful of candidates.
  const result = await searchAvailability(
    { checkIn, checkOut, adults, children, propertyTypes, locations },
    BULK_SEARCH_TIMEOUT_MS
  );
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }
  return NextResponse.json(result);
}

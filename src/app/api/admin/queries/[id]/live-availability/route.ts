import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getLead } from "@/lib/queries/service";
import { findMatchingPropertiesWithStatus } from "@/lib/queries/property-matching";

/** Backs the "Check availability" button on the query detail page — the
 *  live Airbnb lookup this triggers can take several seconds (capped at 8s),
 *  so it only ever runs on explicit staff request, never on page load. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdminApi())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { id } = await params;
  const lead = await getLead(id);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const result = await findMatchingPropertiesWithStatus(lead);
  return NextResponse.json(result);
}

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getLead } from "@/lib/queries/service";
import { findMatchingPropertiesWithStatus } from "@/lib/queries/property-matching";
import { QUERY_DETAIL_SEARCH_TIMEOUT_MS } from "@/lib/data/availability-desk";

/** Backs the search button on the query detail page — the live Airbnb
 *  lookup this triggers can take up to QUERY_DETAIL_SEARCH_TIMEOUT_MS, so it
 *  only ever runs on explicit staff request, never on page load. Staff get a
 *  spinner + elapsed-time label while this is in flight (lead-detail-view.tsx). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdminApi())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { id } = await params;
  const lead = await getLead(id);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const result = await findMatchingPropertiesWithStatus(lead, QUERY_DETAIL_SEARCH_TIMEOUT_MS);
  return NextResponse.json(result);
}

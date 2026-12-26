"use server";

import { requireAdmin } from "@/lib/admin-auth";
import { listConsentEvents, listLeadsForContact } from "@/lib/queries/contacts";

export async function getContactDetailsAction(contactId: string, phoneNormalized: string) {
  await requireAdmin();
  const [events, leads] = await Promise.all([
    listConsentEvents(contactId),
    listLeadsForContact(phoneNormalized),
  ]);
  return { events, leads };
}

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { normalizePhone } from "@/lib/booking/guest-matching";
import { createLead, findLeadsByPhone, addLeadTimelineEntry } from "@/lib/queries/service";
import { parseWhatsAppWebhookPayload, verifyWhatsAppSignature } from "@/lib/queries/whatsapp-webhook";

/** A lead in one of these states is still an open conversation — an inbound
 *  message attaches to it. A closed one (BOOKED/LOST) doesn't get reopened
 *  by a stray message; a new lead is created instead, same reasoning as the
 *  website-enquiry dedup window in website-leads.ts. */
const OPEN_STATUSES = new Set(["NEW", "IN_PROGRESS", "PROPERTY_SHARED", "PRICE_SHARED", "FOLLOW_UP"]);

/** Meta's one-time webhook verification handshake. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const appSecret = process.env.WHATSAPP_APP_SECRET;

  // Signature verification is the ONLY auth on this endpoint — reject
  // anything that doesn't match, never process an unverified payload.
  if (!appSecret || !verifyWhatsAppSignature(rawBody, req.headers.get("x-hub-signature-256"), appSecret)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    // Malformed body — still 200 so Meta doesn't retry-storm a payload that
    // will never parse differently.
    return NextResponse.json({ ok: true });
  }

  const messages = parseWhatsAppWebhookPayload(payload);
  const db = getDb();

  for (const msg of messages) {
    try {
      // Idempotency: Meta retries deliveries on anything but a fast 2xx, so
      // the same message can arrive more than once.
      const [inserted] = await db
        .insert(schema.whatsappWebhookEvents)
        .values({ metaMessageId: msg.metaMessageId, fromPhone: msg.fromPhone, rawPayload: payload as object })
        .onConflictDoNothing({ target: schema.whatsappWebhookEvents.metaMessageId })
        .returning();
      if (!inserted) continue; // already processed

      const account = await db.query.communicationAccounts.findFirst({
        where: eq(schema.communicationAccounts.cloudApiPhoneNumberId, msg.phoneNumberId),
      });

      // A valid phone may already have an open lead; an unparseable one
      // (createLead stores phoneNormalized as null rather than guessing)
      // can never match an existing lead, so it always creates a new one.
      const existing = normalizePhone(msg.fromPhone) ? await findLeadsByPhone(msg.fromPhone) : [];
      const open = existing.find((l) => OPEN_STATUSES.has(l.status));
      const leadId = open?.id ?? (
        await createLead({
          guestName: msg.contactName || msg.fromPhone,
          phone: msg.fromPhone,
          channel: "whatsapp",
          communicationAccountId: account?.id,
        })
      ).id;

      await addLeadTimelineEntry(leadId, {
        type: "incoming_message",
        body: `[Auto-captured via WhatsApp Cloud API] ${msg.body}`,
        channel: "whatsapp",
        communicationAccountId: account?.id,
      });

      await db
        .update(schema.whatsappWebhookEvents)
        .set({ communicationAccountId: account?.id, processedAt: new Date() })
        .where(eq(schema.whatsappWebhookEvents.metaMessageId, msg.metaMessageId));
    } catch (err) {
      // Never let one bad message take down the whole delivery — log and
      // move on, still return 200 below so Meta doesn't retry the others.
      console.error("[whatsapp-webhook] failed to process message", msg.metaMessageId, err);
    }
  }

  return NextResponse.json({ ok: true });
}

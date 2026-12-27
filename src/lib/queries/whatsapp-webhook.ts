/**
 * WhatsApp Cloud API webhook — pure parsing and signature verification
 * (WhatsApp Integration pilot). No DB import here, same pure/DB-split
 * convention as segment-definitions.ts — this stays unit-testable against
 * Meta's documented payload shapes without a database or a live webhook.
 *
 * Scope: only `type: "text"` inbound messages are parsed for this pilot.
 * Other message types (image, location, etc.) are deliberately ignored, not
 * silently mis-parsed — extend here explicitly if/when needed.
 */
import { createHmac, timingSafeEqual } from "crypto";

export type ParsedInboundMessage = {
  metaMessageId: string;
  phoneNumberId: string;
  fromPhone: string;
  contactName?: string;
  body: string;
  timestamp: Date;
};

/** Defensive — any unexpected shape yields an empty array, never a throw.
 *  Meta's webhook delivery must always get a fast 2xx regardless of payload
 *  shape, so parsing failures are data to log, not errors to propagate. */
export function parseWhatsAppWebhookPayload(payload: unknown): ParsedInboundMessage[] {
  const out: ParsedInboundMessage[] = [];
  if (!payload || typeof payload !== "object") return out;
  const entries = (payload as { entry?: unknown }).entry;
  if (!Array.isArray(entries)) return out;

  for (const entry of entries) {
    const changes = (entry as { changes?: unknown })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { value?: unknown })?.value as
        | {
            metadata?: { phone_number_id?: string };
            messages?: unknown[];
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
          }
        | undefined;
      if (!value) continue;
      const phoneNumberId = value.metadata?.phone_number_id;
      if (!phoneNumberId || !Array.isArray(value.messages)) continue;
      const nameByWaId = new Map<string, string | undefined>(
        (value.contacts ?? [])
          .filter((c): c is { wa_id: string; profile?: { name?: string } } => !!c.wa_id)
          .map((c) => [c.wa_id, c.profile?.name]),
      );

      for (const msg of value.messages) {
        const m = msg as {
          id?: string;
          from?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
        };
        if (m.type !== "text" || !m.id || !m.from || !m.text?.body || !m.timestamp) continue;
        out.push({
          metaMessageId: m.id,
          phoneNumberId,
          fromPhone: m.from,
          contactName: nameByWaId.get(m.from),
          body: m.text.body,
          timestamp: new Date(Number(m.timestamp) * 1000),
        });
      }
    }
  }
  return out;
}

/**
 * Verifies Meta's X-Hub-Signature-256 header. This is the ONLY
 * authentication on the webhook endpoint — rejecting anything that doesn't
 * match is the non-negotiable security control, not an optional check.
 */
export function verifyWhatsAppSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  appSecret: string,
): boolean {
  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const provided = signatureHeader.slice("sha256=".length);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"));
}

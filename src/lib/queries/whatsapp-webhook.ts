/**
 * WhatsApp Cloud API webhook — pure parsing and signature verification
 * (WhatsApp Integration pilot). No DB import here, same pure/DB-split
 * convention as segment-definitions.ts — this stays unit-testable against
 * Meta's documented payload shapes without a database or a live webhook.
 *
 * Scope: `type: "text"` (lead-routing, Phase 2) and `type: "button"` (a
 * quick-reply tap — specifically the opt-out footer button every Broadcast
 * Automation Marketing template carries, see docs/broadcast-automation.md)
 * are parsed. Other message types (image, location, etc.) are deliberately
 * ignored, not silently mis-parsed — extend here explicitly if/when needed.
 */
import { createHmac, timingSafeEqual } from "crypto";

export type ParsedInboundMessage = {
  metaMessageId: string;
  phoneNumberId: string;
  fromPhone: string;
  contactName?: string;
  type: "text" | "button";
  /** The message text (type "text") or the tapped button's label (type
   *  "button") — always a human-readable string either way. */
  body: string;
  /** Only present for type "button" — the developer-defined payload Meta
   *  echoes back for whichever quick-reply button was tapped. */
  buttonPayload?: string;
  timestamp: Date;
};

/** Button payload values Broadcast Automation templates must use for their
 *  mandatory opt-out quick-reply (see docs/broadcast-automation.md's
 *  template-submission instructions) — whichever one a template actually
 *  ships with, tapping it here always flips marketing consent off. */
const OPT_OUT_BUTTON_PAYLOADS = new Set(["STOP_PROMOTIONS", "UNSUBSCRIBE"]);

/** A guest can also just type STOP instead of tapping the button — honored
 *  the same way. Matches the whole (trimmed) message, not a substring, so
 *  "stop by our villa" doesn't misfire. */
const OPT_OUT_TEXT = /^(stop|unsubscribe|opt[\s-]?out|cancel)$/i;

export function isOptOutMessage(msg: Pick<ParsedInboundMessage, "type" | "body" | "buttonPayload">): boolean {
  if (msg.type === "button") return Boolean(msg.buttonPayload && OPT_OUT_BUTTON_PAYLOADS.has(msg.buttonPayload));
  return OPT_OUT_TEXT.test(msg.body.trim());
}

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
          button?: { text?: string; payload?: string };
        };
        if (!m.id || !m.from || !m.timestamp) continue;
        const shared = {
          metaMessageId: m.id,
          phoneNumberId,
          fromPhone: m.from,
          contactName: nameByWaId.get(m.from),
          timestamp: new Date(Number(m.timestamp) * 1000),
        };
        if (m.type === "text" && m.text?.body) {
          out.push({ ...shared, type: "text", body: m.text.body });
        } else if (m.type === "button" && m.button?.text) {
          out.push({ ...shared, type: "button", body: m.button.text, buttonPayload: m.button.payload });
        }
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

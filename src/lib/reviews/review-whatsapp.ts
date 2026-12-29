/**
 * Guest-facing WhatsApp sends for review-request automation. Phase 1.
 *
 * Deliberately separate from src/lib/whatsapp-notifier.ts, which only ever
 * messages the fixed ADMIN phone (via Meta Cloud API or CallMeBot) about new
 * inquiries. CallMeBot cannot message arbitrary guest numbers at all (it's
 * bound to one pre-registered phone), so this module uses ONLY the Meta
 * Cloud API, gated by the same WHATSAPP_CLOUD_TOKEN / WHATSAPP_CLOUD_PHONE_ID
 * env vars. Business-initiated messages to a guest outside any open
 * session require an approved template — see docs/review-request-automation.md
 * for the exact templates this expects.
 *
 * Every send here additionally requires the guest's explicit, admin-recorded
 * consent (users.whatsapp_opt_in) — checked by the caller (request-service.ts)
 * before this module is ever invoked. This module itself has no opinion on
 * consent; it only knows how to place one Cloud API call.
 */
const GRAPH_VERSION = "v21.0";

export type WhatsAppSendResult = { ok: boolean; error?: string };

/** Template params may not be empty, contain newlines, or run 4+ spaces —
 *  the same constraint src/lib/whatsapp-notifier.ts works around. */
function sanitizeParam(value: string): string {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > 0 ? flat.slice(0, 900) : "—";
}

/** Guest numbers are stored as a bare 10-digit Indian mobile (no country
 *  code) — the Cloud API requires full MSISDN digits, so a bare 10-digit
 *  number is assumed Indian and gets "91" prepended. A number already
 *  carrying a country code (11+ digits) passes through unchanged. */
function normalizeIndianMsisdn(value: string): string {
  const digits = value.replace(/[^\d]/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/**
 * Sends one approved WhatsApp template message via the Meta Cloud API.
 * Returns ok:false (never throws) when the Cloud API isn't configured, the
 * recipient is empty, or Meta rejects the send — callers persist `error`
 * for admin visibility and retry on the next cron pass.
 */
export async function sendReviewWhatsAppTemplate(input: {
  to: string;
  templateName: string;
  bodyParams: string[];
}): Promise<WhatsAppSendResult> {
  const token = process.env.WHATSAPP_CLOUD_TOKEN;
  const phoneId = process.env.WHATSAPP_CLOUD_PHONE_ID;
  if (!token || !phoneId) {
    return { ok: false, error: "WhatsApp Cloud API is not configured on this server" };
  }
  const to = normalizeIndianMsisdn(input.to);
  if (!to) return { ok: false, error: "no WhatsApp number on file" };

  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: input.templateName,
          language: { code: "en" },
          components: [
            {
              type: "body",
              parameters: input.bodyParams.map((text) => ({ type: "text", text: sanitizeParam(text) })),
            },
          ],
        },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[review-whatsapp] cloud api rejected (${res.status})`, body);
      let message = body;
      try {
        message = JSON.parse(body)?.error?.message ?? body;
      } catch {
        /* not JSON — use the raw body */
      }
      return { ok: false, error: `WhatsApp rejected this (${res.status}): ${message}`.slice(0, 500) };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[review-whatsapp] send failed", err);
    return { ok: false, error: message.slice(0, 500) };
  }
}

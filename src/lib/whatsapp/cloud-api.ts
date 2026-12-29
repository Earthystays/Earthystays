/**
 * Shared Meta WhatsApp Cloud API sender — approved-template business-
 * initiated messages. Used by both guest-facing features that message an
 * arbitrary guest number (review-request automation and booking
 * confirmation); src/lib/whatsapp-notifier.ts is intentionally separate
 * since it only ever messages the fixed ADMIN phone.
 */
const GRAPH_VERSION = "v21.0";

export type WhatsAppSendResult = { ok: boolean; error?: string };

export function isWhatsappCloudConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_CLOUD_PHONE_ID);
}

/** Same number on file the booking-detail admin UI already prefers: the
 *  dedicated WhatsApp number, falling back to the plain phone. */
export function resolveWhatsappNumber(guest: { whatsapp?: string | null; phone?: string | null }): string | null {
  const wa = guest.whatsapp?.trim();
  if (wa) return wa;
  const phone = guest.phone?.trim();
  return phone || null;
}

export type WhatsappEligibility =
  | { attempt: true; to: string }
  | { attempt: false; reason: string };

/**
 * Shared consent gate for every guest-facing WhatsApp send (review requests,
 * booking confirmation): WhatsApp only ever goes out where the guest has
 * explicitly opted in. Consent absence (or no number, or the Cloud API
 * being unconfigured) is a SKIP, not a failure — callers must not count it
 * against a retry budget, so consent granted later still gets a genuine
 * first attempt.
 */
export function evaluateWhatsappEligibility(
  guest: { whatsappOptIn: boolean; whatsapp?: string | null; phone?: string | null },
  cloudConfigured: boolean,
): WhatsappEligibility {
  if (!cloudConfigured) {
    return { attempt: false, reason: "WhatsApp Cloud API is not configured on this server" };
  }
  if (!guest.whatsappOptIn) {
    return { attempt: false, reason: "Guest has not consented to WhatsApp messages" };
  }
  const to = resolveWhatsappNumber(guest);
  if (!to) {
    return { attempt: false, reason: "No WhatsApp number on file for guest" };
  }
  return { attempt: true, to };
}

/** Template params may not be empty, contain newlines, or run 4+ spaces. */
export function sanitizeParam(value: string): string {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > 0 ? flat.slice(0, 900) : "—";
}

/** Guest numbers are stored as a bare 10-digit Indian mobile (no country
 *  code) — the Cloud API requires full MSISDN digits, so a bare 10-digit
 *  number is assumed Indian and gets "91" prepended. A number already
 *  carrying a country code (11+ digits) passes through unchanged. */
export function normalizeIndianMsisdn(value: string): string {
  const digits = value.replace(/[^\d]/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/**
 * Sends one approved WhatsApp template message. Returns ok:false (never
 * throws) when the Cloud API isn't configured, the recipient is empty, or
 * Meta rejects the send — callers persist `error` for admin visibility.
 */
export async function sendWhatsAppTemplate(input: {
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
      console.error(`[whatsapp/cloud-api] rejected (${res.status})`, body);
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
    console.error("[whatsapp/cloud-api] send failed", err);
    return { ok: false, error: message.slice(0, 500) };
  }
}

import { findUserById } from "@/lib/data/users";
import type { Villa } from "@/lib/types";
import type { StoredInquiry } from "@/app/api/inquiries/route";
import { renderBookingConfirmationEmailHtml } from "@/emails/booking-confirmation";
import { renderReviewRequestEmailHtml, renderReviewReminderEmailHtml } from "@/emails/review-request";

/**
 * Outbound notifications (email via Resend), all fire-and-forget and
 * env-gated: without RESEND_API_KEY nothing sends and nothing breaks —
 * the same contract as the existing inquiry email in /api/inquiries.
 *
 * Required env: RESEND_API_KEY. Optional: INQUIRY_FROM_EMAIL (sender).
 */

/** Production origin for links in emails (req.url is unreliable behind Nginx). */
export function appOrigin(): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    try {
      return new URL(process.env.GOOGLE_REDIRECT_URI).origin;
    } catch {
      /* fall through */
    }
  }
  return "http://localhost:3001";
}

export type SendEmailResult = { ok: boolean; error?: string };

/** Returns whether the email was actually accepted by Resend (ok:false when
 *  RESEND_API_KEY is unset, `to` is empty, the request itself failed, OR
 *  Resend returned a non-2xx response — e.g. the sandbox sender's "can only
 *  send to your own address until a domain is verified" rejection, a bad
 *  address, a revoked key, rate limiting — `error` carries Resend's own
 *  message in that case). A prior version of this function only checked
 *  whether `fetch()` itself threw, which it never does for an HTTP error
 *  status (fetch only throws on network-level failures) — so every
 *  API-level rejection was silently reported as a success. Existing callers
 *  fire-and-forget this and don't need the result, but callers that report
 *  back to an admin (e.g. a "send confirmation" button) do. */
export type EmailAttachment = {
  filename: string;
  /** Base64-encoded file content — Resend's own attachment format. */
  content: string;
};

export async function sendEmail(
  to: string,
  subject: string,
  lines: string[],
  options?: { html?: string; attachments?: EmailAttachment[] },
): Promise<SendEmailResult> {
  if (!process.env.RESEND_API_KEY) return { ok: false, error: "RESEND_API_KEY is not configured on this server" };
  if (!to) return { ok: false, error: "no recipient address" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: process.env.INQUIRY_FROM_EMAIL ?? "Earthy Stays <onboarding@resend.dev>",
        to,
        subject,
        text: lines.join("\n"),
        ...(options?.html ? { html: options.html } : {}),
        ...(options?.attachments?.length ? { attachments: options.attachments } : {}),
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      let message = body;
      try {
        message = JSON.parse(body).message ?? body;
      } catch {
        /* not JSON — use the raw body */
      }
      console.error(`[notify] email send rejected by Resend (${res.status})`, body);
      return { ok: false, error: `Resend rejected this (${res.status}): ${message}` };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[notify] email send failed", err);
    return { ok: false, error: message };
  }
}

function fmtStay(q: StoredInquiry): string {
  const bits = [
    q.checkIn && q.checkOut ? `${q.checkIn} → ${q.checkOut}` : "Dates flexible",
    q.guests ? `${q.guests} guest${q.guests === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  return bits.join(" · ");
}

/** New booking request landed on a host-managed listing → tell the host. */
export async function notifyHostOfBookingRequest(villa: Villa, inquiry: StoredInquiry): Promise<void> {
  if (!villa.hostId) return;
  const host = await findUserById(villa.hostId);
  if (!host) return;
  await sendEmail(host.email, `New booking request — ${villa.name}`, [
    `${inquiry.name} wants to stay at ${villa.name}.`,
    fmtStay(inquiry),
    inquiry.message ? `"${inquiry.message}"` : "",
    "",
    `Accept or decline: ${appOrigin()}/host/bookings`,
    "The Earthy Stays concierge sees this request alongside you.",
  ]);
}

/** Host accepted/declined → tell the guest. */
export async function notifyGuestOfDecision(
  villa: Villa,
  inquiry: StoredInquiry,
  decision: "accepted" | "declined",
): Promise<void> {
  const guest = inquiry.guestUserId ? await findUserById(inquiry.guestUserId) : undefined;
  const to = guest?.email ?? inquiry.email;
  if (!to) return;
  if (decision === "accepted") {
    await sendEmail(to, `Your dates are held — ${villa.name}`, [
      `Great news, ${inquiry.name.split(" ")[0]} — the host has accepted your request for ${villa.name}.`,
      fmtStay(inquiry),
      "",
      "The Earthy Stays concierge will contact you shortly to confirm the booking personally.",
      inquiry.guestUserId ? `Message your host: ${appOrigin()}/messages` : "",
    ]);
  } else {
    await sendEmail(to, `About your request — ${villa.name}`, [
      `Hi ${inquiry.name.split(" ")[0]}, unfortunately those dates aren't available at ${villa.name}.`,
      "",
      `Our concierge can suggest similar stays: ${appOrigin()}/villas`,
      "Or reply to this email and we'll help you personally.",
    ]);
  }
}

/**
 * New message in a thread → tell the recipient, but only when this is the
 * first unread message (they'd already seen everything before it). Keeps
 * an active back-and-forth from emailing on every line.
 */
export async function notifyNewMessage(input: {
  recipientUserId: string;
  senderName: string;
  villaName: string;
  body: string;
  recipientIsHost: boolean;
  threadId: string;
  hadUnreadBefore: boolean;
}): Promise<void> {
  if (input.hadUnreadBefore) return;
  const recipient = await findUserById(input.recipientUserId);
  if (!recipient) return;
  const link = input.recipientIsHost
    ? `${appOrigin()}/host/inbox?thread=${input.threadId}`
    : `${appOrigin()}/messages/${input.threadId}`;
  const preview = input.body.length > 120 ? `${input.body.slice(0, 120)}…` : input.body;
  await sendEmail(recipient.email, `New message from ${input.senderName} — ${input.villaName}`, [
    `${input.senderName} sent you a message about ${input.villaName}:`,
    "",
    `"${preview}"`,
    "",
    `Reply: ${link}`,
  ]);
}

/** Listing review decision → tell the host. */
export async function notifyHostOfListingReview(
  villa: Villa,
  decision: "approved" | "rejected",
  reason?: string,
): Promise<void> {
  if (!villa.hostId) return;
  const host = await findUserById(villa.hostId);
  if (!host) return;
  if (decision === "approved") {
    await sendEmail(host.email, `Your listing is live — ${villa.name}`, [
      `${villa.name} has been approved and is now live on Earthy Stays.`,
      "",
      `See it: ${appOrigin()}/villas/${villa.slug}`,
      `Manage it: ${appOrigin()}/host/listings`,
    ]);
  } else {
    await sendEmail(host.email, `Your listing needs changes — ${villa.name}`, [
      `Our team reviewed ${villa.name} and it needs a few changes before going live:`,
      "",
      reason ? `"${reason}"` : "Please review your listing details.",
      "",
      `Edit and resubmit: ${appOrigin()}/host/listings`,
    ]);
  }
}

/**
 * Admin Bookings (Phase 1) — manually triggered from the booking detail
 * page ("Email confirmation" button), never automatic on status change,
 * since this is an offline/manually-finalised booking business and the
 * admin decides when the guest should be told. Takes plain fields rather
 * than a Drizzle row so this module stays independent of which booking
 * backend fetched them.
 *
 * Sends BOTH a branded HTML body (src/emails/booking-confirmation.tsx) and
 * a plain-text fallback built from the same data — Resend delivers
 * multipart, and clients that can't render HTML fall back to the text
 * version automatically. The invoice PDF, when available, is attached.
 */
export async function notifyGuestOfBookingConfirmation(input: {
  to: string;
  guestName: string;
  bookingNumber: string;
  propertyName: string;
  propertyPlace?: string | null;
  heroImageUrl?: string | null;
  checkIn: string;
  checkOut: string;
  nights: number;
  accommodationAmountRupees: number;
  discountRupees: number;
  additionalChargesRupees: number;
  /** Null when GST wasn't applied to this booking. */
  taxableAmountRupees: number | null;
  gstRateBps: number;
  gstAmountRupees: number | null;
  finalAmountRupees: number;
  paidRupees: number;
  balanceDueRupees: number;
  securityDepositRupees: number;
  houseRules?: string[];
  confirmationEmailNote?: string | null;
  /** Base64 PDF content, when the invoice has already been generated. */
  invoicePdfBase64?: string | null;
  invoiceNumber?: string | null;
}): Promise<SendEmailResult> {
  const firstName = input.guestName.trim().split(" ")[0] || "there";
  const inr = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;
  const place = input.propertyPlace ? `, ${input.propertyPlace}` : "";
  const hasGst = input.gstRateBps > 0 && input.taxableAmountRupees != null && input.gstAmountRupees != null;
  const gstPercent = (input.gstRateBps / 100).toFixed(2).replace(/\.00$/, "");

  const invoiceLines = [
    "Invoice",
    "-------",
    `Accommodation: ${inr(input.accommodationAmountRupees)}`,
    ...(input.discountRupees > 0 ? [`Discount: -${inr(input.discountRupees)}`] : []),
    ...(input.additionalChargesRupees > 0 ? [`Additional charges: ${inr(input.additionalChargesRupees)}`] : []),
    ...(hasGst
      ? [`Taxable amount: ${inr(input.taxableAmountRupees!)}`, `GST (${gstPercent}%): ${inr(input.gstAmountRupees!)}`]
      : []),
    `Final amount: ${inr(input.finalAmountRupees)}`,
    `Paid so far: ${inr(input.paidRupees)}`,
    input.balanceDueRupees > 0
      ? `Balance due before/at check-in: ${inr(input.balanceDueRupees)}`
      : "Balance: fully paid.",
    ...(input.securityDepositRupees > 0
      ? [`Refundable security deposit (collected separately): ${inr(input.securityDepositRupees)}`]
      : []),
  ];

  const houseRules = (input.houseRules ?? []).filter((r) => r.trim());
  const houseRulesLines = houseRules.length
    ? ["", "House rules", "-----------", ...houseRules.map((r) => `- ${r}`)]
    : [];

  const noteLines = input.confirmationEmailNote?.trim()
    ? ["", input.confirmationEmailNote.trim()]
    : [];

  // villa.images[0].src is a site-relative path ("/uploads/...") — meaningless
  // inside an email, which has no origin to resolve it against. Resolve to an
  // absolute URL the same way logoUrl below does.
  const heroImageUrl = input.heroImageUrl ? new URL(input.heroImageUrl, appOrigin()).toString() : null;

  const html = renderBookingConfirmationEmailHtml({
    guestFirstName: firstName,
    propertyName: input.propertyName,
    propertyPlace: input.propertyPlace ?? null,
    heroImageUrl,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: input.nights,
    bookingNumber: input.bookingNumber,
    accommodationAmountRupees: input.accommodationAmountRupees,
    discountRupees: input.discountRupees,
    additionalChargesRupees: input.additionalChargesRupees,
    gstRateBps: input.gstRateBps,
    taxableAmountRupees: input.taxableAmountRupees,
    gstAmountRupees: input.gstAmountRupees,
    finalAmountRupees: input.finalAmountRupees,
    paidRupees: input.paidRupees,
    balanceDueRupees: input.balanceDueRupees,
    securityDepositRupees: input.securityDepositRupees,
    houseRules,
    confirmationEmailNote: input.confirmationEmailNote?.trim() || null,
    invoiceAttached: !!input.invoicePdfBase64,
    logoUrl: `${appOrigin()}/brand/logo-email.png`,
    siteUrl: "https://earthystays.com",
  });

  const attachments: EmailAttachment[] = input.invoicePdfBase64
    ? [{ filename: `Invoice-${(input.invoiceNumber ?? input.bookingNumber).replace(/[^a-zA-Z0-9]+/g, "-")}.pdf`, content: input.invoicePdfBase64 }]
    : [];

  return sendEmail(
    input.to,
    `Booking confirmed — ${input.propertyName} (${input.bookingNumber})`,
    [
      `Hi ${firstName},`,
      "",
      `Your booking at ${input.propertyName}${place} is confirmed.`,
      "",
      `Booking number: ${input.bookingNumber}`,
      `Check-in: ${input.checkIn}`,
      `Check-out: ${input.checkOut}`,
      "",
      ...invoiceLines,
      ...houseRulesLines,
      ...noteLines,
      "",
      "We look forward to hosting you. Reply to this email if you have any questions before your stay.",
      "— Earthy Stays",
    ],
    { html, attachments },
  );
}

/** Admin handed an existing listing to a host → welcome them aboard. */
export async function notifyHostOfListingAccess(
  villa: Villa,
  host: { email: string; name: string },
): Promise<void> {
  await sendEmail(host.email, `You now manage ${villa.name} on Earthy Stays`, [
    `Hi ${host.name},`,
    "",
    `The Earthy Stays team has given you host access to ${villa.name}.`,
    "You can update the listing, manage its calendar, and reply to guests from your host dashboard.",
    "",
    `Open your dashboard: ${appOrigin()}/host`,
    `See the listing: ${appOrigin()}/villas/${villa.slug}`,
    "",
    "Sign in with this email address to get started.",
  ]);
}

/** Shared input for both review-request emails below. */
type ReviewRequestEmailInput = {
  to: string;
  guestName: string;
  propertyName: string;
  propertyPlace?: string | null;
  heroImageUrl?: string | null;
  reviewUrl: string;
};

/** Review-request automation (Phase 1) — the first post-checkout ask. */
export async function notifyGuestOfReviewRequest(input: ReviewRequestEmailInput): Promise<SendEmailResult> {
  const firstName = input.guestName.trim().split(" ")[0] || "there";
  const heroImageUrl = input.heroImageUrl ? new URL(input.heroImageUrl, appOrigin()).toString() : null;
  const html = renderReviewRequestEmailHtml({
    guestFirstName: firstName,
    propertyName: input.propertyName,
    propertyPlace: input.propertyPlace ?? null,
    heroImageUrl,
    reviewUrl: input.reviewUrl,
    logoUrl: `${appOrigin()}/brand/logo-email.png`,
    siteUrl: "https://earthystays.com",
  });
  return sendEmail(
    input.to,
    `How was ${input.propertyName}? Share your review`,
    [
      `Hi ${firstName},`,
      "",
      `Thank you for staying at ${input.propertyName}. We'd love to hear how it went — it takes under two minutes.`,
      "",
      `Write your review: ${input.reviewUrl}`,
      "",
      "This link is personal to your stay and stays valid for 30 days.",
      "— Earthy Stays",
    ],
    { html },
  );
}

/** Review-request automation (Phase 1) — the 48h reminder, only ever sent
 *  while the booking still has no submitted review. */
export async function notifyGuestOfReviewReminder(input: ReviewRequestEmailInput): Promise<SendEmailResult> {
  const firstName = input.guestName.trim().split(" ")[0] || "there";
  const heroImageUrl = input.heroImageUrl ? new URL(input.heroImageUrl, appOrigin()).toString() : null;
  const html = renderReviewReminderEmailHtml({
    guestFirstName: firstName,
    propertyName: input.propertyName,
    propertyPlace: input.propertyPlace ?? null,
    heroImageUrl,
    reviewUrl: input.reviewUrl,
    logoUrl: `${appOrigin()}/brand/logo-email.png`,
    siteUrl: "https://earthystays.com",
  });
  return sendEmail(
    input.to,
    `Still thinking it over? — ${input.propertyName}`,
    [
      `Hi ${firstName},`,
      "",
      `Just a quick reminder — we'd still love to hear about your stay at ${input.propertyName}.`,
      "",
      `Write your review: ${input.reviewUrl}`,
      "",
      "Already left a review? You can ignore this — thank you!",
      "— Earthy Stays",
    ],
    { html },
  );
}

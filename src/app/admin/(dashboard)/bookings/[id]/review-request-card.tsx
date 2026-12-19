"use client";

/** Review-request status + manual controls. Phase 1 (Guest Review Automation). */
import { useState, useTransition } from "react";
import { Loader2, Send, Ban, Star } from "lucide-react";
import { toast } from "sonner";
import {
  resendReviewRequestLinkAction,
  revokeReviewRequestLinkAction,
  setGuestWhatsappOptInAction,
} from "../actions";

export type ReviewRequestDetail = {
  status: "active" | "reminded" | "submitted" | "revoked";
  emailSentAt: string | null;
  emailAttemptCount: number;
  emailLastError: string | null;
  whatsappSentAt: string | null;
  whatsappAttemptCount: number;
  whatsappLastError: string | null;
  reminderEmailSentAt: string | null;
  reminderWhatsappSentAt: string | null;
  finalEmailSentAt: string | null;
  reviewId: string | null;
  expiresAt: string;
  revokedAt: string | null;
};

const DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function ChannelStatus({ label, sentAt, attemptCount, lastError }: { label: string; sentAt: string | null; attemptCount: number; lastError: string | null }) {
  const failed = !sentAt && attemptCount > 0 && lastError && !lastError.toLowerCase().includes("consent") && !lastError.toLowerCase().includes("not configured") && !lastError.toLowerCase().includes("no whatsapp number");
  const skipped = !sentAt && attemptCount === 0 && lastError;
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <dt className="shrink-0 text-[#8A8072]">{label}</dt>
      <dd className="min-w-0 flex-1 text-right text-[#2A2A2A]">
        {sentAt ? (
          <span className="text-[#3E6B4C]">Sent {DATE_FMT.format(new Date(sentAt))}</span>
        ) : skipped ? (
          <span className="text-[#8A8072]" title={lastError ?? undefined}>Skipped — {lastError}</span>
        ) : failed ? (
          <span className="text-[#B84A45]" title={lastError ?? undefined}>
            Failed ({attemptCount}× tried){lastError ? ` — ${lastError}` : ""}
          </span>
        ) : (
          <span className="text-[#A79E8E]">Not sent yet</span>
        )}
      </dd>
    </div>
  );
}

export function ReviewRequestCard({
  bookingId,
  guestId,
  hasCheckedOut,
  guestWhatsappOptIn,
  reviewRequest,
}: {
  bookingId: string;
  guestId: string;
  hasCheckedOut: boolean;
  guestWhatsappOptIn: boolean;
  reviewRequest: ReviewRequestDetail | null;
}) {
  const [pending, startTransition] = useTransition();
  const [consentPending, startConsentTransition] = useTransition();
  const [optIn, setOptIn] = useState(guestWhatsappOptIn);

  function resend() {
    startTransition(async () => {
      const result = await resendReviewRequestLinkAction(bookingId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const parts = [result.emailSent ? "email sent" : `email failed${result.emailError ? ` (${result.emailError})` : ""}`];
      parts.push(
        result.whatsappSent
          ? "WhatsApp sent"
          : result.whatsappSkippedReason
            ? `WhatsApp skipped (${result.whatsappSkippedReason})`
            : `WhatsApp failed${result.whatsappError ? ` (${result.whatsappError})` : ""}`,
      );
      toast.success(`Review link resent — ${parts.join(", ")}`);
    });
  }

  function revoke() {
    startTransition(async () => {
      const result = await revokeReviewRequestLinkAction(bookingId);
      if (!result.ok) toast.error(result.error ?? "Could not revoke link");
      else toast.success("Review link revoked");
    });
  }

  function toggleConsent() {
    const next = !optIn;
    setOptIn(next);
    startConsentTransition(async () => {
      const result = await setGuestWhatsappOptInAction(guestId, next);
      if (!result.ok) {
        setOptIn(!next);
        toast.error(result.error ?? "Could not update consent");
      }
    });
  }

  return (
    <section className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
      <div className="flex items-center justify-between border-b border-[hsl(38_18%_92%)] px-5 py-4">
        <h2 className="admin-card-title flex items-center gap-1.5">
          <Star className="h-3.5 w-3.5" />
          Review request
        </h2>
        {reviewRequest?.reviewId && (
          <span className="rounded-full bg-[#D8E9DD] px-2.5 py-1 text-[11px] font-medium text-[#3E6B4C]">Submitted</span>
        )}
      </div>

      <div className="px-5 py-4">
        <label className="flex items-center justify-between gap-3 rounded-xl bg-[hsl(38_30%_97%)] px-3 py-2.5 text-xs">
          <span className="font-medium text-[#4A4235]">Guest consents to WhatsApp messages</span>
          <input
            type="checkbox"
            checked={optIn}
            disabled={consentPending}
            onChange={toggleConsent}
            className="h-4 w-4 accent-[#5D7050]"
          />
        </label>
      </div>

      {!hasCheckedOut ? (
        <p className="px-5 pb-5 text-xs text-[#8A8072]">
          Available once this booking has checked out (auto-checkout flips a Checked-in booking to Checked-out the
          day after its checkout date, or mark it manually) — review requests then send automatically ~2-3h after
          checkout, a first reminder at 48h, and a final reminder at 5 days.
        </p>
      ) : !reviewRequest ? (
        <div className="px-5 pb-5">
          <p className="text-xs text-[#8A8072]">
            No review request has gone out yet (the cron sends one automatically a couple of hours after checkout).
          </p>
          <button
            type="button"
            onClick={resend}
            disabled={pending}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#4A4235] transition-colors hover:bg-[hsl(38_30%_93%)] disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send review link now
          </button>
        </div>
      ) : (
        <>
          <dl className="space-y-3 px-5 pb-4">
            <ChannelStatus label="Email" sentAt={reviewRequest.emailSentAt} attemptCount={reviewRequest.emailAttemptCount} lastError={reviewRequest.emailLastError} />
            <ChannelStatus label="WhatsApp" sentAt={reviewRequest.whatsappSentAt} attemptCount={reviewRequest.whatsappAttemptCount} lastError={reviewRequest.whatsappLastError} />
            {(reviewRequest.reminderEmailSentAt || reviewRequest.reminderWhatsappSentAt) && (
              <div className="flex items-start justify-between gap-3 text-xs">
                <dt className="shrink-0 text-[#8A8072]">First reminder (48h)</dt>
                <dd className="min-w-0 flex-1 text-right text-[#2A2A2A]">
                  Sent {DATE_FMT.format(new Date((reviewRequest.reminderEmailSentAt ?? reviewRequest.reminderWhatsappSentAt)!))}
                </dd>
              </div>
            )}
            {reviewRequest.finalEmailSentAt && (
              <div className="flex items-start justify-between gap-3 text-xs">
                <dt className="shrink-0 text-[#8A8072]">Final reminder (5 days)</dt>
                <dd className="min-w-0 flex-1 text-right text-[#2A2A2A]">
                  Sent {DATE_FMT.format(new Date(reviewRequest.finalEmailSentAt))}
                </dd>
              </div>
            )}
            <div className="flex items-start justify-between gap-3 text-xs">
              <dt className="shrink-0 text-[#8A8072]">Link expires</dt>
              <dd className="min-w-0 flex-1 text-right text-[#2A2A2A]">{DATE_FMT.format(new Date(reviewRequest.expiresAt))}</dd>
            </div>
            {reviewRequest.revokedAt && (
              <div className="flex items-start justify-between gap-3 text-xs">
                <dt className="shrink-0 text-[#8A8072]">Revoked</dt>
                <dd className="min-w-0 flex-1 text-right text-[#B84A45]">{DATE_FMT.format(new Date(reviewRequest.revokedAt))}</dd>
              </div>
            )}
          </dl>

          {!reviewRequest.reviewId && (
            <div className="flex flex-wrap gap-2 border-t border-[hsl(38_18%_92%)] px-5 py-4">
              <button
                type="button"
                onClick={resend}
                disabled={pending}
                className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#4A4235] transition-colors hover:bg-[hsl(38_30%_93%)] disabled:opacity-60"
              >
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                {reviewRequest.revokedAt ? "Regenerate & send" : "Resend link"}
              </button>
              {!reviewRequest.revokedAt && (
                <button
                  type="button"
                  onClick={revoke}
                  disabled={pending}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#B84A45] transition-colors hover:bg-[#F6D8D4] disabled:opacity-60"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Revoke link
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

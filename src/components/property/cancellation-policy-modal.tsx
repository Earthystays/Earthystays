"use client";

import { Calendar } from "lucide-react";
import type { Villa } from "@/lib/types";
import { InfoModal } from "@/components/property/info-modal";

const PRESET_LABEL: Record<string, string> = {
  flexible: "Flexible",
  moderate: "Moderate",
  strict: "Strict",
  custom: "Custom",
};

/** True only when the property's actual data says so — either every
 *  configured refund tier is 0%, or (with no tiers) the free-text
 *  description itself reads as non-refundable. Never inferred from the
 *  preset name alone: this codebase's "strict" preset default text is
 *  "50% refund up to 30 days... no refund within 30 days", not 0%, so a
 *  property can be preset "strict" without being non-refundable. */
function isNonRefundable(policy: NonNullable<Villa["cancellationPolicy"]>): boolean {
  if (policy.refundTiers && policy.refundTiers.length > 0) {
    return policy.refundTiers.every((t) => t.refundPercent === 0);
  }
  const desc = (policy.description ?? "").toLowerCase();
  return /non-refundable|non refundable|not refundable|0%\s*refund/.test(desc);
}

/** Human label for one tier (sorted desc by threshold), derived purely from
 *  the numeric thresholds — "45+ days" for the top tier, "30–44 days" for a
 *  middle tier, "Less than 15 days" for the bottom one. Nothing invented. */
function tierRangeLabel(tiers: { daysBeforeCheckIn: number }[], i: number): string {
  const days = tiers[i].daysBeforeCheckIn;
  const prevDays = tiers[i - 1]?.daysBeforeCheckIn;
  if (prevDays === undefined) return `${days}+ days before check-in`;
  if (i === tiers.length - 1) return `Less than ${prevDays} days before check-in`;
  const upper = prevDays - 1;
  return upper > days
    ? `${days}–${upper} days before check-in`
    : `${days} day${days === 1 ? "" : "s"} before check-in`;
}

export function CancellationPolicyModal({
  open,
  onOpenChange,
  policy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policy: NonNullable<Villa["cancellationPolicy"]>;
}) {
  const tiers = [...(policy.refundTiers ?? [])].sort(
    (a, b) => b.daysBeforeCheckIn - a.daysBeforeCheckIn,
  );
  const nonRefundable = isNonRefundable(policy);

  const presetBadge = policy.preset && (
    <span className="inline-flex items-center rounded-full bg-sage/10 px-3 py-1 text-xs font-medium capitalize text-sage">
      {PRESET_LABEL[policy.preset] ?? policy.preset}
    </span>
  );

  return (
    <InfoModal
      open={open}
      onOpenChange={onOpenChange}
      title="Cancellation Policy"
      icon={Calendar}
    >
      {nonRefundable ? (
        <div className="space-y-4 px-6 py-5">
          {presetBadge}
          <p className="font-display text-xl font-bold text-foreground">
            Non-refundable booking
          </p>
          <p className="font-numeric text-3xl font-bold tabular-nums text-foreground">
            0% Refund
          </p>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            {policy.description ||
              "All bookings are non-refundable once confirmed. Please review your travel dates carefully before confirming your reservation."}
          </p>
        </div>
      ) : (
        <div className="space-y-6 px-6 py-5">
          {presetBadge}

          {tiers.length > 0 && (
            <ul className="space-y-3">
              {tiers.map((tier, i) => (
                <li
                  key={tier.daysBeforeCheckIn}
                  className="flex items-baseline justify-between gap-4 rounded-xl border border-border/60 bg-muted/30 px-4 py-3"
                >
                  <span className="font-numeric text-lg font-semibold tabular-nums text-foreground">
                    {tier.refundPercent}% Refund
                  </span>
                  <span className="text-right text-sm text-muted-foreground">
                    {tierRangeLabel(tiers, i)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {policy.description && (
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground">
              {policy.description}
            </p>
          )}

          {tiers.length === 0 && !policy.description && (
            <p className="text-sm text-muted-foreground">
              Ask us about this property&apos;s cancellation terms when you inquire.
            </p>
          )}
        </div>
      )}
    </InfoModal>
  );
}

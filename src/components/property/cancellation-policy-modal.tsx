"use client";

import { ShieldCheck } from "lucide-react";
import type { Villa } from "@/lib/types";
import { InfoModal } from "@/components/property/info-modal";

const PRESET_LABEL: Record<string, string> = {
  flexible: "Flexible",
  moderate: "Moderate",
  strict: "Strict",
  custom: "Custom",
};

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

  return (
    <InfoModal
      open={open}
      onOpenChange={onOpenChange}
      title="Cancellation Policy"
      icon={ShieldCheck}
    >
      <div className="space-y-6 px-6 py-5">
        {policy.preset && (
          <span className="inline-flex items-center rounded-full bg-sage/10 px-3 py-1 text-xs font-medium capitalize text-sage">
            {PRESET_LABEL[policy.preset] ?? policy.preset}
          </span>
        )}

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
    </InfoModal>
  );
}

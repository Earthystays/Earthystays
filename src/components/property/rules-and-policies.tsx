"use client";

import { useState } from "react";
import { Calendar, Home, Info, LogIn, LogOut, ShieldCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Villa } from "@/lib/types";
import type { StayInfoItem } from "@/lib/stay-info";
import { HouseRulesModal } from "@/components/property/house-rules-modal";
import { CancellationPolicyModal } from "@/components/property/cancellation-policy-modal";
import { StayInformationModal } from "@/components/property/stay-information-modal";
import { buildRulesSummary } from "@/lib/house-rules-summary";

type TabId = "rules" | "cancellation" | "stay";

type Tab = { id: TabId; label: string; icon: LucideIcon };

const SUMMARY_ICONS: Record<string, LucideIcon> = {
  "Check-in": LogIn,
  "Check-out": LogOut,
  "Max Guests": Users,
  "Security Deposit": ShieldCheck,
};

export function RulesAndPolicies({
  houseRules,
  cancellationPolicy,
  stayInfo,
  maxGuests,
}: {
  houseRules: string[];
  cancellationPolicy?: Villa["cancellationPolicy"];
  stayInfo: StayInfoItem[];
  maxGuests: number;
}) {
  const [openTab, setOpenTab] = useState<TabId | null>(null);

  const hasCancellation = !!(
    cancellationPolicy &&
    (cancellationPolicy.preset || cancellationPolicy.description)
  );

  const tabs: Tab[] = [
    ...(houseRules.length > 0
      ? [{ id: "rules" as const, label: "House Rules", icon: Home }]
      : []),
    ...(hasCancellation
      ? [{ id: "cancellation" as const, label: "Cancellation Policy", icon: Calendar }]
      : []),
    ...(stayInfo.length > 0
      ? [{ id: "stay" as const, label: "Stay Information", icon: Info }]
      : []),
  ];

  if (tabs.length === 0) return null;

  const summary = buildRulesSummary(houseRules, maxGuests);

  return (
    <div>
      <h2 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        Rules &amp; Policies
      </h2>
      <span className="mt-3 block h-[3px] w-14 rounded-full bg-sage" aria-hidden="true" />
      <p className="mt-3 max-w-xl text-muted-foreground">
        Everything you need to know for a smooth and comfortable stay.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = openTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOpenTab(tab.id)}
              className={`inline-flex items-center gap-2.5 rounded-full border px-5 py-3 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground hover:border-primary/40"
              }`}
            >
              <Icon className="h-4.5 w-4.5" strokeWidth={1.5} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {summary.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 rounded-2xl bg-sand/60 px-5 py-5 sm:flex sm:flex-nowrap sm:items-center sm:px-7 sm:py-6">
          {summary.map((item) => {
            const Icon = SUMMARY_ICONS[item.label] ?? Info;
            return (
              <div
                key={item.label}
                className="flex items-center gap-3 sm:flex-1 sm:border-r sm:border-border/70 sm:pr-6 sm:last:border-r-0 sm:last:pr-0"
              >
                <Icon className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.5} aria-hidden="true" />
                <div>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">{item.value}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {houseRules.length > 0 && (
        <HouseRulesModal
          open={openTab === "rules"}
          onOpenChange={(o) => setOpenTab(o ? "rules" : null)}
          rules={houseRules}
        />
      )}
      {hasCancellation && cancellationPolicy && (
        <CancellationPolicyModal
          open={openTab === "cancellation"}
          onOpenChange={(o) => setOpenTab(o ? "cancellation" : null)}
          policy={cancellationPolicy}
        />
      )}
      {stayInfo.length > 0 && (
        <StayInformationModal
          open={openTab === "stay"}
          onOpenChange={(o) => setOpenTab(o ? "stay" : null)}
          items={stayInfo}
        />
      )}
    </div>
  );
}

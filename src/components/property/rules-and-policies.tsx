"use client";

import { useState } from "react";
import { Home, Info, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Villa } from "@/lib/types";
import type { StayInfoItem } from "@/lib/stay-info";
import { HouseRulesModal } from "@/components/property/house-rules-modal";
import { CancellationPolicyModal } from "@/components/property/cancellation-policy-modal";
import { StayInformationModal } from "@/components/property/stay-information-modal";

type TabId = "rules" | "cancellation" | "stay";

type Tab = { id: TabId; label: string; icon: LucideIcon };

export function RulesAndPolicies({
  houseRules,
  cancellationPolicy,
  stayInfo,
}: {
  houseRules: string[];
  cancellationPolicy?: Villa["cancellationPolicy"];
  stayInfo: StayInfoItem[];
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
      ? [{ id: "cancellation" as const, label: "Cancellation Policy", icon: ShieldCheck }]
      : []),
    ...(stayInfo.length > 0
      ? [{ id: "stay" as const, label: "Stay Information", icon: Info }]
      : []),
  ];

  if (tabs.length === 0) return null;

  return (
    <div>
      <div className="flex flex-wrap gap-2 rounded-xl border border-border/60 bg-card p-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = openTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOpenTab(tab.id)}
              className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors ${
                active
                  ? "border-sage bg-sage/10 text-sage"
                  : "border-transparent text-muted-foreground hover:bg-muted/40"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.5} />
              {tab.label}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Know what to expect before you book — tap a topic above for full details.
      </p>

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

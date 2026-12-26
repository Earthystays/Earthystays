"use client";

import {
  Baby,
  Ban,
  CircleDot,
  Clock,
  Home,
  IdCard,
  PawPrint,
  ShieldCheck,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import { InfoModal, InfoRow, InfoRowIcon } from "@/components/property/info-modal";

/** Purely decorative — picks a glyph from keywords in the rule's own text.
 *  Never changes or reinterprets the rule itself; falls back to a generic
 *  bullet when nothing matches. */
function pickRuleIcon(rule: string): LucideIcon {
  const r = rule.toLowerCase();
  if (r.includes("check-in") || r.includes("check in") || r.includes("check-out") || r.includes("check out"))
    return Clock;
  if (r.includes("deposit")) return ShieldCheck;
  if (r.includes("smok")) return Ban;
  if (r.includes("pet")) return PawPrint;
  if (r.includes("noise") || r.includes("quiet")) return VolumeX;
  if (r.includes("identif") || r.includes("registra") || r.includes("guest id"))
    return IdCard;
  if (r.includes("child")) return Baby;
  return CircleDot;
}

export function HouseRulesModal({
  open,
  onOpenChange,
  rules,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rules: string[];
}) {
  return (
    <InfoModal open={open} onOpenChange={onOpenChange} title="House Rules" icon={Home}>
      <div>
        {rules.map((rule, i) => (
          <InfoRow key={i} icon={<InfoRowIcon icon={pickRuleIcon(rule)} />}>
            {rule}
          </InfoRow>
        ))}
      </div>
    </InfoModal>
  );
}

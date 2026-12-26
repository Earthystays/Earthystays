"use client";

import { Info } from "lucide-react";
import type { StayInfoItem } from "@/lib/stay-info";
import { InfoModal, InfoRow } from "@/components/property/info-modal";

export function StayInformationModal({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: StayInfoItem[];
}) {
  return (
    <InfoModal open={open} onOpenChange={onOpenChange} title="Stay Information" icon={Info}>
      <div>
        {items.map((item) => (
          <InfoRow key={item.label} icon={item.icon}>
            {item.label}
          </InfoRow>
        ))}
      </div>
    </InfoModal>
  );
}

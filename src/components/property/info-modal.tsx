"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Shared modal shell for the three Rules & Policies popups (House Rules,
 * Cancellation Policy, Stay Information) — same width, header style, close
 * button position and scroll behaviour across all three (Phase 8).
 */
export function InfoModal({
  open,
  onOpenChange,
  title,
  icon: Icon,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-[calc(100%-2rem)] max-h-[85vh] gap-0 overflow-hidden rounded-2xl p-0">
        <DialogHeader className="sticky top-0 z-10 flex-row items-center gap-3 border-b border-border/60 bg-popover px-6 py-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sage/10 text-sage">
            <Icon className="h-4.5 w-4.5" strokeWidth={1.5} />
          </span>
          <DialogTitle className="font-title text-lg font-semibold text-foreground">
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="max-h-[calc(85vh-4.5rem)] overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

/** One icon + text row, thin separator — shared by all three modals.
 *  `icon` is a rendered element (not a component reference) so callers can
 *  build it from data that may have come from a Server Component — a bare
 *  component reference can't cross that boundary, a rendered element can. */
export function InfoRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-border/50 px-6 py-4 last:border-b-0">
      {icon}
      <p className="text-[15px] leading-relaxed text-foreground">{children}</p>
    </div>
  );
}

/** Standard icon treatment for an InfoRow — pass the icon component in. */
export function InfoRowIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <Icon
      className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sage"
      strokeWidth={1.5}
      aria-hidden="true"
    />
  );
}

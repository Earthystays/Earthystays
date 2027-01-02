"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, Minus, Plus, Users as UsersIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Guests = {
  adults: number;
  children: number;
  infants: number;
  rooms: number;
};

export const DEFAULT_GUESTS: Guests = {
  adults: 2,
  children: 0,
  infants: 0,
  rooms: 1,
};

type Props = {
  value: Guests;
  onChange: (g: Guests) => void;
  /** Called when the user hits the confirm button. Receives the chosen Guests
   *  directly so callers don't have to wait for state to update. */
  onApplyAndSearch?: (g: Guests) => void;
  className?: string;
  /** Single, compact trigger button (used inside the villa inquiry form). */
  compactTrigger?: boolean;
  /** Label for the confirm button. Defaults to "Apply & Search". */
  applyLabel?: string;
  /** Show the "Children and infants are included…" info line above the footer. */
  showFooterNote?: boolean;
  /** Plain counts (2) vs padded/plus (02, 1+). Defaults to false. */
  plainCounts?: boolean;
};

export function GuestsPicker({
  value,
  onChange,
  onApplyAndSearch,
  className = "",
  compactTrigger = false,
  applyLabel = "Apply & Search",
  showFooterNote = false,
  plainCounts = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [desktopRight, setDesktopRight] = useState<number | undefined>(undefined);
  const [draft, setDraft] = useState<Guests>(value);
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: document.body only exists client-side, so the portal target can't be known until after mount
    setMounted(true);
  }, []);

  function toggle() {
    setOpen((o) => {
      if (!o && !isMobile) {
        // Anchor the popover's right edge to the trigger's right edge, so it
        // opens near the control instead of dead-center of the whole screen
        // (which looked disconnected/floating when the trigger sits in a
        // right-hand sidebar). Vertical centering + the max-height clamp
        // below still guarantee it never overflows the viewport.
        const rect = ref.current?.getBoundingClientRect();
        if (rect) setDesktopRight(document.documentElement.clientWidth - rect.right);
      }
      return !o;
    });
  }

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    // The compact trigger is often used inside a mobile bottom sheet, which
    // animates with a CSS transform — that makes the sheet itself the
    // containing block for any `position: fixed` descendant, so the
    // fixed/centered desktop popover would render relative to the sheet
    // instead of the real viewport. Keep mobile anchored in normal flow
    // (absolute, below the trigger) and just scroll it into view instead.
    if (!open || !isMobile) return;
    const id = window.setTimeout(() => {
      panelRef.current?.scrollIntoView({ behavior: "instant", block: "end" });
    }, 50);
    return () => window.clearTimeout(id);
  }, [open, isMobile]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: prime local draft from parent value on open
    if (open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      const target = e.target as Node;
      // The desktop panel is portaled to document.body (to escape the
      // sticky sidebar's stacking context — see the render below), so it's
      // no longer a DOM descendant of `ref`. Treat a click inside either as
      // "inside".
      if (ref.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  function clear() {
    setDraft(DEFAULT_GUESTS);
  }

  function applyAndSearch() {
    onChange(draft);
    setOpen(false);
    onApplyAndSearch?.(draft);
  }

  function set<K extends keyof Guests>(key: K, mutator: (n: number) => number) {
    setDraft((d) => ({ ...d, [key]: mutator(d[key]) }));
  }

  const totalPeople = value.adults + value.children;
  const summary = plainCounts
    ? `${totalPeople} Guest${totalPeople === 1 ? "" : "s"} · ${value.rooms} Room${value.rooms === 1 ? "" : "s"}`
    : `${totalPeople} Guest${totalPeople === 1 ? "" : "s"}, ${value.rooms}+ Room${value.rooms === 1 ? "" : "s"}`;

  const numFmt = plainCounts ? (n: number) => String(n) : (n: number) => String(n).padStart(2, "0");
  const roomsFmt = plainCounts ? (n: number) => String(n) : (n: number) => `${n}+`;

  const panelContent = (
    <>
      <div className="grid divide-y divide-border/60">
        <StepperRow
          title="Adults"
          hint="Age 13 years and above"
          value={draft.adults}
          min={1}
          max={30}
          format={numFmt}
          onMinus={() => set("adults", (n) => Math.max(1, n - 1))}
          onPlus={() => set("adults", (n) => Math.min(30, n + 1))}
        />
        <StepperRow
          title="Children"
          hint="Age 3–12 years"
          value={draft.children}
          min={0}
          max={20}
          format={numFmt}
          onMinus={() => set("children", (n) => Math.max(0, n - 1))}
          onPlus={() => set("children", (n) => Math.min(20, n + 1))}
        />
        <StepperRow
          title="Infants"
          hint="Age 0–2 years"
          value={draft.infants}
          min={0}
          max={10}
          format={numFmt}
          onMinus={() => set("infants", (n) => Math.max(0, n - 1))}
          onPlus={() => set("infants", (n) => Math.min(10, n + 1))}
        />
        <StepperRow
          title="Rooms"
          value={draft.rooms}
          min={1}
          max={20}
          format={roomsFmt}
          onMinus={() => set("rooms", (n) => Math.max(1, n - 1))}
          onPlus={() => set("rooms", (n) => Math.min(20, n + 1))}
        />
      </div>
      {showFooterNote && (
        <div className="flex items-start gap-2 border-t border-border/60 bg-sand/40 px-4 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Children and infants are included in the total guests count.</span>
        </div>
      )}
      <div className="flex items-center gap-3 border-t border-border/60 bg-muted/30 p-4">
        <Button
          type="button"
          variant="outline"
          onClick={clear}
          className="h-11 flex-1 justify-center rounded-md text-sm font-semibold tracking-wide"
        >
          Clear
        </Button>
        <Button
          type="button"
          onClick={applyAndSearch}
          className="h-11 flex-1 justify-center rounded-md text-sm font-semibold tracking-wide"
        >
          {applyLabel}
        </Button>
      </div>
    </>
  );

  return (
    <div ref={ref} className={`relative ${className}`}>
      {compactTrigger ? (
        <button
          type="button"
          onClick={toggle}
          className="flex w-full items-center gap-3 rounded-md border border-border/70 bg-background px-4 py-3 text-left transition-colors hover:bg-muted/40"
        >
          <UsersIcon className="h-4 w-4 shrink-0 text-forest-green" />
          <span className="min-w-0 flex-1 text-[14px] text-foreground">{summary}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={toggle}
          className="flex w-full items-start gap-2.5 px-5 py-2.5 text-left transition-colors hover:bg-muted/40"
        >
          <UsersIcon className="mt-1 h-4 w-4 shrink-0 text-terracotta" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Guests
            </span>
            <span className="block text-[15px] text-foreground">{summary}</span>
          </span>
        </button>
      )}

      {open && isMobile && (
        <div
          ref={panelRef}
          className="absolute left-0 right-0 top-full z-50 mt-3 flex max-h-[70vh] w-auto flex-col overflow-y-auto rounded-2xl border border-border/60 bg-card shadow-2xl"
        >
          {panelContent}
        </div>
      )}

      {/* Desktop: rendered through a portal straight to document.body. The
          trigger lives inside the page's sticky sidebar (`<aside>`), which —
          despite having no explicit z-index — still establishes its own
          stacking context because it's `position: sticky`. Any z-index on a
          descendant (however high) is scoped to that context and can never
          outrank a sibling stacking context elsewhere on the page, such as
          the sticky section-tabs nav bar (z-30): it painted on top of this
          popover's top portion even at z-50. Portaling to body escapes the
          aside's stacking context entirely, the same fix Radix/Headless UI
          use for this exact class of bug. */}
      {open && !isMobile && mounted &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              right: desktopRight,
              top: "50%",
              transform: "translateY(-50%)",
              maxHeight: "calc(100vh - 6rem)",
            }}
            className="z-50 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-y-auto rounded-2xl border border-border/60 bg-card shadow-2xl"
          >
            {panelContent}
          </div>,
          document.body,
        )}
    </div>
  );
}

function StepperRow({
  title,
  hint,
  value,
  min,
  max,
  format,
  onMinus,
  onPlus,
}: {
  title: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  format: (n: number) => string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <div className="flex items-center justify-between px-5 py-3.5">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-foreground">{title}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMinus}
          disabled={value <= min}
          aria-label={`Decrease ${title.toLowerCase()}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="font-numeric w-7 text-center text-base font-semibold tabular-nums text-foreground">
          {format(value)}
        </span>
        <button
          type="button"
          onClick={onPlus}
          disabled={value >= max}
          aria-label={`Increase ${title.toLowerCase()}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

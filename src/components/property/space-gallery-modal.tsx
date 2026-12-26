"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Dialog, DialogClose, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PhotoCarousel } from "@/components/photo-carousel";
import { X } from "lucide-react";
import type { Image as VillaImage } from "@/lib/types";

/**
 * Full-screen lightbox for an "Explore the Spaces" card. Reuses
 * PhotoCarousel for swipe/next-prev (native CSS scroll-snap, already proven
 * elsewhere in this codebase) instead of hand-rolled gesture code. Built
 * directly on the Dialog primitives (not the small-dialog DialogContent
 * default) so it can go full-bleed — Base UI's Dialog.Root still provides
 * escape-to-close, overlay-click-to-close, focus trap and scroll lock.
 */
export function SpaceGalleryModal({
  open,
  onOpenChange,
  tag,
  images,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tag: string;
  images: VillaImage[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className="bg-black/80" />
        <DialogPrimitive.Popup
          data-slot="dialog-content"
          className="fixed top-1/2 left-1/2 z-50 h-dvh w-screen -translate-x-1/2 -translate-y-1/2 bg-black outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 sm:h-[88vh] sm:max-w-5xl sm:rounded-2xl"
        >
          <div className="flex h-full flex-col">
            <div className="flex shrink-0 items-center justify-between px-4 py-3 sm:px-5">
              <p className="text-sm font-medium text-white">{tag}</p>
              <DialogClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-white hover:bg-white/10 hover:text-white"
                  />
                }
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </DialogClose>
            </div>
            <div className="relative min-h-0 flex-1">
              <PhotoCarousel
                images={images}
                maxImages={images.length}
                counterStyle="text"
                priority
                sizes="(min-width: 640px) 80vw, 100vw"
              />
            </div>
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}

"use client";

import Image from "next/image";
import { useState } from "react";
import { Bath } from "lucide-react";
import type { Image as VillaImage, BedroomDetail } from "@/lib/types";
import { categorizePhoto } from "@/lib/photo-categories";
import { SpaceGalleryModal } from "@/components/property/space-gallery-modal";

type Space = {
  tag: string;
  cover: VillaImage;
  images: VillaImage[];
  count: number;
};

/**
 * Priority order for Spaces tiles. The first match wins:
 *   1. Bedrooms (sorted numerically — Bedroom 1, Bedroom 2, Bedroom 10)
 *   2. Living Area / Living Room
 *   3. Swimming Pool / Pool
 *   4. Kitchen
 *   5. Exterior / Facade
 *   50. Anything else (Dining, Balcony, Garden, Bath, etc.) — alpha-sorted
 *   99. Literal "Other" — always last
 */
function tagPriority(tag: string): { primary: number; secondary: number | string } {
  const t = tag.toLowerCase().trim();
  if (t.includes("bedroom") || t.includes("suite")) {
    const num = t.match(/\d+/);
    return { primary: 1, secondary: num ? parseInt(num[0], 10) : 0 };
  }
  if (t.includes("living")) return { primary: 2, secondary: t };
  if (t.includes("pool") || t.includes("swimming")) return { primary: 3, secondary: t };
  if (t.includes("kitchen")) return { primary: 4, secondary: t };
  if (t.includes("exterior") || t.includes("facade")) return { primary: 5, secondary: t };
  if (t === "other" || t === "others") return { primary: 99, secondary: t };
  return { primary: 50, secondary: t };
}

function buildSpaces(images: VillaImage[]): Space[] {
  const map = new Map<string, Space>();
  for (const img of images) {
    const tag = (img.tag && img.tag.trim()) || categorizePhoto(img.alt);
    if (!map.has(tag)) {
      map.set(tag, { tag, cover: img, images: [img], count: 1 });
    } else {
      const s = map.get(tag)!;
      s.images.push(img);
      s.count += 1;
    }
  }
  const list = Array.from(map.values());
  list.sort((a, b) => {
    const pa = tagPriority(a.tag);
    const pb = tagPriority(b.tag);
    if (pa.primary !== pb.primary) return pa.primary - pb.primary;
    if (typeof pa.secondary === "number" && typeof pb.secondary === "number") {
      return pa.secondary - pb.secondary;
    }
    return String(pa.secondary).localeCompare(String(pb.secondary));
  });
  return list;
}

/** Finds the bedroomDetail (bed type, ensuite) matching a Spaces tile's tag,
 *  so the bed size can be shown directly on the photo instead of in a
 *  separate "Sleeping arrangement" section. */
function findBedroomDetail(
  tag: string,
  bedroomDetails: BedroomDetail[],
): BedroomDetail | undefined {
  const t = tag.toLowerCase().trim();
  return bedroomDetails.find((d) => d.label.toLowerCase().trim() === t);
}

export function SpacesGrid({
  images,
  bedroomDetails = [],
}: {
  images: VillaImage[];
  bedroomDetails?: BedroomDetail[];
}) {
  const spaces = buildSpaces(images);
  const [openTag, setOpenTag] = useState<string | null>(null);
  if (spaces.length === 0) return null;

  const openSpace = spaces.find((s) => s.tag === openTag);

  return (
    // overflow-hidden on the outer wrapper is defensive: it prevents the
    // slider's wide content from ever pushing the parent column wider than
    // the viewport, which previously caused the page to render at a tiny
    // mobile scale.
    <div className="min-w-0 overflow-hidden">
      <h3 className="font-display text-xl font-bold tracking-tight text-foreground">
        Spaces
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Tap any space to see more photos.
      </p>
      <div className="mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {spaces.map((space) => {
          const detail = findBedroomDetail(space.tag, bedroomDetails);
          return (
            <div
              key={space.tag}
              className="w-[68vw] max-w-[280px] shrink-0 snap-start sm:w-[42vw] sm:max-w-none lg:w-[calc((100%-1.5rem)/3)]"
            >
              <button
                type="button"
                onClick={() => setOpenTag(space.tag)}
                className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted text-left"
              >
                <Image
                  src={space.cover.src}
                  alt={space.cover.alt}
                  fill
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 42vw, 68vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {detail?.bedType && (
                  <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-sm">
                    {detail.bedType}
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3">
                  <p className="text-sm font-semibold text-white">{space.tag}</p>
                  {space.count > 1 && (
                    <p className="text-[11px] text-white/80">
                      {space.count} photo{space.count === 1 ? "" : "s"}
                    </p>
                  )}
                </div>
              </button>
              {detail?.ensuite && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Bath className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.5} />
                  Attached bathroom
                </p>
              )}
            </div>
          );
        })}
      </div>

      {openSpace && (
        <SpaceGalleryModal
          open={!!openTag}
          onOpenChange={(o) => setOpenTag(o ? openSpace.tag : null)}
          tag={openSpace.tag}
          images={openSpace.images}
        />
      )}
    </div>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Minimum horizontal drag (px) before a touch gesture counts as a swipe
 *  rather than an incidental vertical-scroll wobble. */
const SWIPE_THRESHOLD_PX = 40;

export type HeroSlide = {
  image: { src: string; alt: string };
  /** Optional video that replaces the image when set. Must be a direct
   *  URL to an mp4/webm/mov file. Looped, muted, autoplays inline. */
  videoSrc?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  chip?: string;
  href: string;
};

const ROTATE_MS = 6500;

function SlideDots({
  count,
  active,
  onSelect,
  className = "",
}: {
  count: number;
  active: number;
  onSelect: (idx: number) => void;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {Array.from({ length: count }, (_, idx) => (
        <button
          key={idx}
          onClick={() => onSelect(idx)}
          aria-label={`Go to slide ${idx + 1}`}
          className={`rounded-full transition-all ${
            idx === active
              ? "h-2.5 w-2.5 bg-white ring-2 ring-white/40"
              : "h-2 w-2 bg-white/55 hover:bg-white/80"
          }`}
        />
      ))}
    </div>
  );
}

export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [i, setI] = useState(0);
  const playing = useRef(true);
  const last = useRef(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (slides.length < 2) return;
    const id = setInterval(() => {
      if (!playing.current) return;
      if (Date.now() - last.current < ROTATE_MS - 100) return;
      last.current = Date.now();
      setI((p) => (p + 1) % slides.length);
    }, 500);
    return () => clearInterval(id);
  }, [slides.length]);

  function goto(idx: number) {
    last.current = Date.now();
    setI((idx + slides.length) % slides.length);
  }

  return (
    <section
      className="relative h-[42vh] min-h-[320px] md:h-[88vh] md:min-h-[620px]"
      onMouseEnter={() => {
        playing.current = false;
      }}
      onMouseLeave={() => {
        playing.current = true;
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartX.current;
        touchStartX.current = null;
        if (startX === null) return;
        const endX = e.changedTouches[0]?.clientX ?? startX;
        const delta = endX - startX;
        if (Math.abs(delta) < SWIPE_THRESHOLD_PX) return;
        goto(delta < 0 ? i + 1 : i - 1);
      }}
    >
      {slides.map((s, idx) => (
        <div
          key={idx}
          className={`absolute inset-0 transition-opacity duration-1000 ${
            idx === i ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          aria-hidden={idx !== i}
        >
          {s.videoSrc ? (
            <video
              src={s.videoSrc}
              autoPlay
              loop
              muted
              playsInline
              poster={s.image.src}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <Image
              src={s.image.src}
              alt={s.image.alt}
              fill
              priority={idx === 0}
              sizes="100vw"
              className="object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/30 to-black/65" />
          <div className="container-page absolute inset-0 flex flex-col items-center justify-center text-center text-white">
            {s.eyebrow && (
              <p className="text-xs uppercase tracking-[0.22em] text-white/80">
                {s.eyebrow}
              </p>
            )}
            {/* Every slide renders into the DOM at once (opacity/aria-hidden
                toggle which one shows) so only slide 0 may be an H1 — the
                rest become H2s or the page ships with N H1s. */}
            {idx === 0 ? (
              <h1 className="mt-3 max-w-3xl font-display text-[clamp(34px,8.5vw,38px)] leading-[1.1] sm:text-4xl md:text-5xl lg:text-[56px]">
                {s.title}
              </h1>
            ) : (
              <h2 className="mt-3 max-w-3xl font-display text-[clamp(34px,8.5vw,38px)] leading-[1.1] sm:text-4xl md:text-5xl lg:text-[56px]">
                {s.title}
              </h2>
            )}
            {s.subtitle && (
              <p className="mt-4 max-w-xl text-base text-white/85 sm:text-lg">
                {s.subtitle}
              </p>
            )}
            {s.chip && (
              <Link
                href={s.href}
                className="mt-8 inline-flex items-center rounded-full border border-white/60 bg-white/0 px-6 py-2.5 text-sm transition-colors hover:bg-white hover:text-foreground"
              >
                {s.chip}
              </Link>
            )}
          </div>
        </div>
      ))}

      {slides.length > 1 && (
        <>
          <button
            onClick={() => goto(i - 1)}
            aria-label="Previous slide"
            className="absolute left-4 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-white/50 bg-black/20 p-3 text-white backdrop-blur transition-colors hover:bg-black/40 md:block md:left-8"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => goto(i + 1)}
            aria-label="Next slide"
            className="absolute right-4 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-white/50 bg-black/20 p-3 text-white backdrop-blur transition-colors hover:bg-black/40 md:block md:right-8"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Positioned below the CTA with comfortable, consistent spacing
              on mobile; unchanged position on desktop. A single shared
              instance (rather than one per slide) so it never double-
              renders during the crossfade between slides. */}
          <SlideDots
            count={slides.length}
            active={i}
            onSelect={goto}
            className="absolute bottom-16 left-1/2 z-10 -translate-x-1/2 md:bottom-32"
          />
        </>
      )}
    </section>
  );
}

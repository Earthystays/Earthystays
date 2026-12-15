import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Optimization is OFF (`unoptimized: true`). It was briefly re-enabled
    // on the theory that atomic writes (writeFileAtomic in api/admin/upload)
    // had fixed the optimizer's "received null" failures on newly-uploaded
    // /uploads/* files — that fixed a *different* race (a reader catching a
    // short/empty file mid-write) but not this one. Reproduced 2026-12-04:
    // a freshly uploaded file is a valid, complete JPEG on disk and serves
    // fine as a plain static file, but /_next/image still 400s on it
    // ("isn't a valid image") until the Node process restarts — the
    // optimizer's internal local-file lookup doesn't see files written
    // after the process started. Since uploads are already resized/
    // recompressed by sharp at upload time (api/admin/upload), the
    // remaining optimization value is small next to breaking every photo
    // upload flow in the admin until a manual restart. Leave this off
    // unless that underlying Next/Turbopack caching behavior is fixed.
    unoptimized: true,
    // WebP only, deliberately: AVIF encodes far slower and this is a small
    // shared VPS. WebP already gives most of the saving. (No effect while
    // unoptimized is true, kept for if optimization is ever re-enabled.)
    formats: ["image/webp"],
    // Uploaded filenames embed a timestamp + random id and are never
    // rewritten, so a derivative stays valid forever. Cache hard.
    minimumCacheTTL: 31536000,
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.sanity.io" },
      // Google reviewer avatars (Places API review import)
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // Airbnb experience photos (interim until downloaded to /uploads)
      { protocol: "https", hostname: "a0.muscache.com" },
    ],
  },
};

export default nextConfig;

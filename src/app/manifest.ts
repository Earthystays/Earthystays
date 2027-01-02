import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Earthy Stays",
    short_name: "Earthy Stays",
    description:
      "Curated villa rentals across India's coastlines, hills, and heritage cities.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F2EEE6",
    theme_color: "#3E4A3A",
    icons: [
      { src: "/icon-48.png", sizes: "48x48", type: "image/png" },
      { src: "/icon-96.png", sizes: "96x96", type: "image/png" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      // Maskable icons get cropped to a safe-zone circle by the OS launcher,
      // so they need a real (opaque) fill behind the mark rather than the
      // transparent background the plain icon-*.png files use.
      { src: "/icon-192-opaque.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512-opaque.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

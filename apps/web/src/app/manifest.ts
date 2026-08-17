import type { MetadataRoute } from "next";

// PWA manifest (experiência instalável). Ícone servido por app/icon.svg.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fusion Buy AI",
    short_name: "Fusion Buy",
    description: "A forma mais agradável de encontrar, comparar e comprar.",
    start_url: "/",
    display: "standalone",
    background_color: "#08080a",
    theme_color: "#08080a",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

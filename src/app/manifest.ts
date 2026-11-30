import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Weather",
    short_name: "Weather",
    description: "Hour-by-hour and 7-day forecasts with rain and severe-weather alerts.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#9fcff7",
    theme_color: "#5aa7f0",
    categories: ["weather", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
